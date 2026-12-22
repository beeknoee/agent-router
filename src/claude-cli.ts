import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { clearAccountHealthEntry, readAccountHealthMap, recentAccountHealth, type AccountHealthError } from './metrics'
import { cacheModelCatalog, mapRouting, type RouteMode, type Tier } from './routing'
import { CONFIG_PATH, DATA_DIR, accountsInOrder } from './state'
import { parseSubscriptionDate } from './subscription-date'

export type ClaudeCliMode = 'off' | 'on'
type CliProvider = 'codex' | 'claude'
export type ClaudeCliStatus = 'ok' | 'login' | 'missing' | 'unknown'
export type ClaudeTierTarget = { model: string; effort: string }
export type ClaudeModelRouting = Record<RouteMode, Record<Tier, ClaudeTierTarget>>
type RoutingInput = Partial<Record<RouteMode, Partial<Record<Tier, string | Partial<ClaudeTierTarget>>>>>
export interface ClaudeAccountInfo {
  email?: string
  plan?: string
  authMethod?: string
  subscriptionUntil?: string
  subscriptionEstimated?: boolean
}
export type ClaudeCliAccount = ClaudeAccountInfo
export type ClaudeCliConfig = { mode: ClaudeCliMode; showCard: boolean; routing: ClaudeModelRouting }
type UsageWindow = { used: number; resetsAt: number; mins: number }
export type ClaudeCliLimits = { at: number; p?: UsageWindow; s?: UsageWindow }
type Probe = {
  status: ClaudeCliStatus
  account?: ClaudeCliAccount
  limits?: ClaudeCliLimits
  healthError?: AccountHealthError
}
export type ClaudeAccountEntry = { id: string; label: string; configDir: string; locked?: boolean; lastEmail?: string }
export type ClaudeAccountSlot = ClaudeAccountEntry & Probe & { isDefault: boolean; isActive: boolean; locked: boolean }
type AccountsStore = { activeId: string; accounts: ClaudeAccountEntry[]; orderUpdatedAt?: number }
type AccountProbes = { activeId: string; slots: ClaudeAccountSlot[] }
export type ClaudeCliPublicState = ClaudeCliConfig & Probe & {
  accounts?: ClaudeAccountSlot[]
  activeAccountId?: string
  catalogModels?: string[]
}

export const CLAUDE_MODEL_OPTIONS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'] as const
export const CLAUDE_EFFORT_OPTIONS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
export const DEFAULT_CLAUDE_ROUTING: ClaudeModelRouting = {
  read: {
    easy: { model: 'claude-haiku-5-5', effort: 'low' },
    medium: { model: 'claude-sonnet-5-5', effort: 'medium' },
    hard: { model: 'claude-opus-5-5', effort: 'high' },
  },
  write: {
    easy: { model: 'claude-sonnet-5-5', effort: 'high' },
    medium: { model: 'claude-sonnet-5-5', effort: 'high' },
    hard: { model: 'claude-opus-5-5', effort: 'high' },
  },
}
export const CLAUDE_CLI_PATH = join(DATA_DIR, 'claude-cli.json')
export const CLAUDE_ACCOUNTS_PATH = join(DATA_DIR, 'claude-accounts.json')
const LIMITS_CACHE_PATH = join(DATA_DIR, 'claude-limits-cache.json')
const MODELS_CACHE_PATH = join(DATA_DIR, 'claude-models-cache.json')
const REMOTE_MODELS_TTL_MS = 6 * 60 * 60 * 1000
const SESSION_PATH = join(DATA_DIR, 'claude-session-accounts.json')
const PROVIDERS_PATH = join(DATA_DIR, 'session-providers.json')
const SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000

const BARE_ALIAS_MAP: Record<string, string> = {
  opus: 'claude-opus-5-5',
  sonnet: 'claude-sonnet-5-5',
  haiku: 'claude-haiku-5-5',
  fable: 'claude-fable-5-2',
}

function resolveRouting(routing?: RoutingInput, fallback = DEFAULT_CLAUDE_ROUTING): ClaudeModelRouting {
  return mapRouting((mode, tier) => {
    const target = routing?.[mode]?.[tier]
    const rawModel = typeof target === 'string' ? target : target?.model
    const trimmed = typeof rawModel === 'string' ? rawModel.trim() : ''
    const migrated = BARE_ALIAS_MAP[trimmed.toLowerCase()] || trimmed
    const effort = typeof target === 'object' ? target?.effort : undefined
    return {
      model: migrated || fallback[mode][tier].model,
      effort: CLAUDE_EFFORT_OPTIONS.find(level => level === effort) ?? fallback[mode][tier].effort,
    }
  })
}

function normalizeMode(mode: unknown): ClaudeCliMode {
  return mode === 'off' ? 'off' : 'on'
}

export function readClaudeCliConfig(): ClaudeCliConfig {
  let cfg: { mode?: unknown; showCard?: boolean; routing?: RoutingInput } = {}
  try { cfg = JSON.parse(readFileSync(CLAUDE_CLI_PATH, 'utf8')) ?? {} } catch {}
  return {
    mode: normalizeMode(cfg.mode),
    showCard: cfg.showCard !== false,
    routing: resolveRouting(cfg.routing),
  }
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(DATA_DIR, { recursive: true })
  const temp = `${path}.${randomUUID()}.tmp`
  writeFileSync(temp, JSON.stringify(value, null, 2) + '\n', 'utf8')
  renameSync(temp, path)
}

function saveConfig(cfg: ClaudeCliConfig): ClaudeCliConfig {
  writeJson(CLAUDE_CLI_PATH, cfg)
  return cfg
}

export function setClaudeCliMode(mode: ClaudeCliMode | 'primary' | 'fallback'): ClaudeCliConfig {
  return saveConfig({ ...readClaudeCliConfig(), mode: normalizeMode(mode) })
}

export function setClaudeShowCard(show: boolean): ClaudeCliConfig {
  return saveConfig({ ...readClaudeCliConfig(), showCard: show })
}

export function saveClaudeModelRouting(routing: RoutingInput): ClaudeCliConfig {
  const cfg = readClaudeCliConfig()
  return saveConfig({ ...cfg, routing: resolveRouting(routing, cfg.routing) })
}

export function resetClaudeModelRouting(): ClaudeCliConfig {
  return saveClaudeModelRouting(DEFAULT_CLAUDE_ROUTING)
}

type ModelsCache = { fetchedAt: number; models: string[] }

function readRemoteModelsCache(): ModelsCache {
  try {
    const parsed = JSON.parse(readFileSync(MODELS_CACHE_PATH, 'utf8'))
    const models = Array.isArray(parsed?.models)
      ? parsed.models.filter((id: unknown): id is string => typeof id === 'string' && id.startsWith('claude-') && !id.includes('/'))
      : []
    const fetchedAt = typeof parsed?.fetchedAt === 'number' && Number.isFinite(parsed.fetchedAt) ? parsed.fetchedAt : 0
    return { fetchedAt, models }
  } catch {
    return { fetchedAt: 0, models: [] }
  }
}

export async function fetchClaudeRemoteModels(configDir?: string, force = false): Promise<string[]> {
  const cached = readRemoteModelsCache()
  const now = Date.now()
  if (!force && cached.models.length > 0 && now - cached.fetchedAt < REMOTE_MODELS_TTL_MS) {
    return cached.models
  }
  try {
    const credentials = JSON.parse(readFileSync(join(configDir || join(homedir(), '.claude'), '.credentials.json'), 'utf8'))
    const oauth = credentials?.claudeAiOauth
    const token = oauth?.accessToken
    if (typeof token !== 'string' || !token) return cached.models
    if (typeof oauth?.expiresAt === 'number' && Number.isFinite(oauth.expiresAt) && oauth.expiresAt <= now) {
      return cached.models
    }
    const res = await fetch('https://api.anthropic.com/v1/models?limit=50', {
      headers: {
        Authorization: `Bearer ${token}`,
        'anthropic-beta': 'oauth-2025-04-20',
        'anthropic-version': '2023-06-01',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    })
    if (!res.ok) return cached.models
    const body = await res.json() as { data?: Array<{ id?: unknown }> }
    const models = (Array.isArray(body?.data) ? body.data : [])
      .map(m => (typeof m?.id === 'string' ? m.id.trim() : ''))
      .filter(id => id.startsWith('claude-') && !id.includes('/'))
    if (models.length > 0) {
      try { writeJson(MODELS_CACHE_PATH, { fetchedAt: now, models }) } catch {}
      return models
    }
  } catch {
    // Remote model list is best-effort; fall back to local catalog.
  }
  return cached.models
}

const claudeCatalog = cacheModelCatalog(configDir => {
  const models = new Set<string>()
  const dirs = [...new Set([configDir, join(homedir(), '.claude')].filter((d): d is string => Boolean(d)))]
  for (const baseDir of dirs) {
    try {
      const catDir = join(baseDir, 'cache', 'model-catalog')
      const files = readdirSync(catDir).filter(f => f.endsWith('.json'))
      const parsed: Array<{ isCc: boolean; fetchedAt: number; ids: string[] }> = []
      for (const file of files) {
        try {
          const data = JSON.parse(readFileSync(join(catDir, file), 'utf8'))
          const list = data?.catalog?.config?.models
          if (!Array.isArray(list)) continue
          const ids = list
            .map((m: { id?: unknown }) => (typeof m?.id === 'string' ? m.id.trim() : ''))
            .filter((id: string) => id.startsWith('claude-') && !id.includes('/'))
          if (ids.length > 0) {
            parsed.push({
              isCc: file.endsWith('-cc.json') || data?.catalog?.surface === 'cc',
              fetchedAt: typeof data?.fetchedAt === 'number' ? data.fetchedAt : 0,
              ids,
            })
          }
        } catch {}
      }
      // Prefer the freshest catalog first (whether -cc.json or -ccd.json), then tie-break by -cc.
      parsed.sort((a, b) => b.fetchedAt - a.fetchedAt || Number(b.isCc) - Number(a.isCc))
      if (parsed.length > 0) {
        for (const id of parsed[0].ids) models.add(id)
        break
      }
    } catch {}
  }
  if (models.size === 0) {
    for (const model of CLAUDE_MODEL_OPTIONS) models.add(model)
    try {
      const stats = JSON.parse(readFileSync(join(configDir || join(homedir(), '.claude'), 'stats-cache.json'), 'utf8'))
      for (const model of Object.keys(stats?.modelUsage || {})) {
        if (model.startsWith('claude-') && !model.includes('/')) models.add(model)
      }
    } catch {}
  }
  return models
})

export function readClaudeModelCatalog(configDir?: string, routing = readClaudeCliConfig().routing): string[] {
  const models = new Set<string>(readRemoteModelsCache().models)
  for (const id of claudeCatalog(configDir)) models.add(id)
  for (const tiers of Object.values(routing)) {
    for (const { model } of Object.values(tiers)) {
      if (model && !BARE_ALIAS_MAP[model.toLowerCase()]) models.add(model)
    }
  }
  return [...models]
}

// The delegate uses the same lock for session selection, reservations and cooldowns.
function withLock<T>(path: string, action: () => T): T {
  mkdirSync(DATA_DIR, { recursive: true })
  const lock = path + '.lock'
  const deadline = Date.now() + 2000
  for (;;) {
    try {
      writeFileSync(lock, '', { flag: 'wx' })
      break
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || Date.now() >= deadline) throw error
      const stat = statSync(lock, { throwIfNoEntry: false })
      if (stat && Date.now() - stat.mtimeMs > 60000) {
        try { unlinkSync(lock) } catch {}
      } else {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
      }
    }
  }
  try { return action() } finally { unlinkSync(lock) }
}

function readStoredObject<T>(path: string, initial: T): T {
  try { return JSON.parse(readFileSync(path, 'utf8')) ?? initial } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    return initial
  }
}

export function readActiveCliProvider(): CliProvider {
  try {
    const cfg = readStoredObject<Record<string, unknown>>(CONFIG_PATH, {})
    if (cfg.active_cli_provider === 'claude') return 'claude'
  } catch {}
  return 'codex'
}

export function setActiveCliProvider(provider: CliProvider): void {
  withLock(CONFIG_PATH, () => {
    writeJson(CONFIG_PATH, { ...readStoredObject(CONFIG_PATH, {}), active_cli_provider: provider })
  })
}

type ProviderStore = { sessions: Record<string, { provider: CliProvider; updatedAt: number }> }

export function readSessionProvider(sessionId: string): CliProvider | '' {
  if (!sessionId || sessionId === 'unknown') return ''
  try {
    const pin = readStoredObject<ProviderStore>(PROVIDERS_PATH, { sessions: {} }).sessions?.[sessionId]
    if (pin?.updatedAt > Date.now() - SESSION_MAX_AGE && (pin.provider === 'claude' || pin.provider === 'codex')) return pin.provider
  } catch {}
  return ''
}

export function pinSessionProvider(sessionId: string, provider: CliProvider): void {
  if (!sessionId || sessionId === 'unknown') return
  withLock(PROVIDERS_PATH, () => {
    const { sessions } = readStoredObject<ProviderStore>(PROVIDERS_PATH, { sessions: {} })
    const now = Date.now()
    const recent = Object.entries(sessions || {}).filter(([id, pin]) => id !== sessionId && pin?.updatedAt > now - SESSION_MAX_AGE)
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, 49)
    writeJson(PROVIDERS_PATH, { sessions: { [sessionId]: { provider, updatedAt: now }, ...Object.fromEntries(recent) } })
  })
}

export function readClaudeAccountsStore(): AccountsStore {
  const defaultAccount: ClaudeAccountEntry = { id: 'default', label: 'Claude #1', configDir: '' }
  const accounts: ClaudeAccountEntry[] = []
  let defaultIndex: number | undefined
  let parsed: Partial<AccountsStore>
  try { parsed = JSON.parse(readFileSync(CLAUDE_ACCOUNTS_PATH, 'utf8')) } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    return { activeId: 'default', accounts: [defaultAccount] }
  }
  if (!Array.isArray(parsed?.accounts)) throw new Error('Invalid Claude accounts store.')
  for (const item of parsed.accounts) {
    const lastEmail = typeof item?.lastEmail === 'string' && item.lastEmail.trim() ? item.lastEmail.trim() : undefined
    if (item?.id === 'default') {
      defaultIndex ??= accounts.length
      defaultAccount.locked = item.locked === true
      if (lastEmail) defaultAccount.lastEmail = lastEmail
    } else if (typeof item?.id === 'string' && /^[\w-]+$/.test(item.id) && accounts.length < 9 && !accounts.some(a => a.id === item.id)) {
      const configDir = typeof item.configDir === 'string' && item.configDir.trim()
      accounts.push({
        id: item.id, label: `Claude #${accounts.length + 1}`,
        configDir: configDir || join(DATA_DIR, 'claude-profiles', item.id), locked: item.locked === true,
        ...(lastEmail ? { lastEmail } : {}),
      })
    }
  }
  accounts.splice(defaultIndex ?? 0, 0, defaultAccount)
  numberClaudeAccounts(accounts)
  const activeId = accounts.find(a => a.id === parsed.activeId)?.id ?? 'default'
  // Keep the reorder stamp across later writes of this store.
  const orderUpdatedAt = Number.isFinite(parsed.orderUpdatedAt) ? parsed.orderUpdatedAt : undefined
  return { activeId, accounts, ...(orderUpdatedAt ? { orderUpdatedAt } : {}) }
}

function editAccounts<T extends { ok: boolean }>(edit: (store: AccountsStore) => T): T & { store: AccountsStore } {
  return withLock(CLAUDE_ACCOUNTS_PATH, () => {
    const store = readClaudeAccountsStore()
    const result = edit(store)
    if (result.ok) writeJson(CLAUDE_ACCOUNTS_PATH, store)
    return { ...result, store }
  })
}

export function addClaudeAccount() {
  return editAccounts((store): { ok: boolean; account?: ClaudeAccountEntry } => {
    if (store.accounts.length >= 10) return { ok: false }
    const id = randomUUID()
    const configDir = join(DATA_DIR, 'claude-profiles', id)
    mkdirSync(configDir, { recursive: true })
    const account = { id, label: `Claude #${store.accounts.length + 1}`, configDir }
    store.accounts.push(account)
    return { ok: true, account }
  })
}

function numberClaudeAccounts(accounts: ClaudeAccountEntry[]) {
  accounts.forEach((account, i) => { account.label = `Claude #${i + 1}` })
}

export function reorderClaudeAccounts(order: string[]): { ok: boolean; store: AccountsStore } {
  return editAccounts(store => {
    store.accounts = accountsInOrder(store.accounts, order)
    numberClaudeAccounts(store.accounts)
    store.orderUpdatedAt = Date.now()
    return { ok: true }
  })
}

export function removeClaudeAccount(id: string) {
  return editAccounts(store => {
    const index = store.accounts.findIndex(a => a.id === id)
    if (id === 'default' || index < 0) return { ok: false }
    store.accounts.splice(index, 1)
    numberClaudeAccounts(store.accounts)
    if (store.activeId === id) store.activeId = store.accounts.find(a => !a.locked)?.id ?? 'default'
    return { ok: true }
  })
}

export function setActiveClaudeAccount(id: string) {
  return editAccounts(store => {
    const account = store.accounts.find(a => a.id === id)
    if (!account || account.locked) return { ok: false, reason: account ? 'locked' : 'missing' }
    store.activeId = id
    return { ok: true }
  })
}

export function toggleClaudeAccountLock(id: string) {
  return editAccounts(store => {
    const account = store.accounts.find(a => a.id === id)
    if (!account) return { ok: false, locked: false, label: id }
    account.locked = !account.locked
    if (store.accounts.find(a => a.id === store.activeId)?.locked) {
      store.activeId = store.accounts.find(a => !a.locked)?.id ?? store.activeId
    }
    return { ok: true, locked: account.locked, label: account.label }
  })
}

type SessionState = {
  sessions: Record<string, { accountId: string; updatedAt: number }>
  cooldowns: Record<string, number>
  inFlight: { accountId: string; pid: number; session: string; startedAt: number }[]
}

function readSessions(): SessionState {
  try { return JSON.parse(readFileSync(SESSION_PATH, 'utf8')) } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    return { sessions: {}, cooldowns: {}, inFlight: [] }
  }
}

export function readClaudeSessionAccountId(sessionId: string): string {
  try {
    const pin = readSessions().sessions?.[sessionId]
    if (typeof pin?.accountId === 'string' && pin.updatedAt > Date.now() - SESSION_MAX_AGE) return pin.accountId
  } catch {}
  return ''
}

export function pinClaudeSessionAccount(sessionId: string, accountId: string): void {
  if (!sessionId || sessionId === 'unknown' || !accountId) return
  withLock(SESSION_PATH, () => {
    const store = readSessions()
    const now = Date.now()
    const recent = Object.entries(store.sessions || {}).filter(([id, pin]) => id !== sessionId && pin?.updatedAt > now - SESSION_MAX_AGE)
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, 49)
    store.sessions = { ...Object.fromEntries(recent), [sessionId]: { accountId, updatedAt: now } }
    writeJson(SESSION_PATH, store)
  })
}

/** Drops cached limits, health and cooldown that belong to the previous sign-in. */
export function clearClaudeAccountCaches(accountId: string, configDir?: string): void {
  const cache = readLimitsCache()
  const cacheKey = configDir || 'default'
  if (Object.hasOwn(cache, cacheKey)) {
    delete cache[cacheKey]
    writeLimitsCache(cache)
  }
  clearAccountHealthEntry(`claude:${accountId}`)
  try {
    if (!Object.hasOwn(readSessions().cooldowns ?? {}, accountId)) return
    withLock(SESSION_PATH, () => {
      const store = readSessions()
      if (!store.cooldowns) return
      delete store.cooldowns[accountId]
      writeJson(SESSION_PATH, store)
    })
  } catch { /* A stale cooldown expires on its own; never fail login or logout over it. */ }
}

function profileEnv(configDir?: string) {
  return configDir ? { ...process.env, CLAUDE_CONFIG_DIR: configDir } : process.env
}

function usageWindow(window: { utilization?: unknown; resets_at?: unknown } | null | undefined, mins: number): UsageWindow | undefined {
  if (typeof window?.utilization !== 'number' || !Number.isFinite(window.utilization) || typeof window.resets_at !== 'string') return
  const resetsAt = Date.parse(window.resets_at)
  if (Number.isFinite(resetsAt)) return { used: window.utilization, resetsAt, mins }
}

type LimitsCacheEntry = { limits?: ClaudeCliLimits; healthError?: AccountHealthError; nextFetchAfter: number; rateLimited?: boolean }

function normalizeLimits(limits: ClaudeCliLimits | undefined, now: number): ClaudeCliLimits | undefined {
  if (!limits) return undefined
  const p = limits.p ? (limits.p.resetsAt > 0 && limits.p.resetsAt <= now ? { ...limits.p, used: 0 } : limits.p) : undefined
  const s = limits.s ? (limits.s.resetsAt > 0 && limits.s.resetsAt <= now ? { ...limits.s, used: 0 } : limits.s) : undefined
  return { ...limits, p, s }
}

function readLimitsCache(): Record<string, LimitsCacheEntry> {
  try {
    const parsed = JSON.parse(readFileSync(LIMITS_CACHE_PATH, 'utf8'))
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeLimitsCache(cache: Record<string, LimitsCacheEntry>): void {
  try { writeJson(LIMITS_CACHE_PATH, cache) } catch {}
}

// Re-read before writing: accounts are probed in parallel and share this file.
function saveLimitsEntry(key: string, entry: LimitsCacheEntry): void {
  writeLimitsCache({ ...readLimitsCache(), [key]: entry })
}

async function fetchClaudeLimits(configDir?: string, accountId = 'default', force = false): Promise<{ limits?: ClaudeCliLimits; healthError?: AccountHealthError }> {
  const cacheKey = configDir || 'default'
  const cached = readLimitsCache()[cacheKey]
  const now = Date.now()
  const cachedLimits = normalizeLimits(cached?.limits, now)
  // A manual refresh skips the normal TTL, but never an active 429 backoff.
  if (cached && now < cached.nextFetchAfter && (!force || cached.rateLimited)) {
    return { limits: cachedLimits, healthError: cached.healthError }
  }
  try {
    const credentials = JSON.parse(readFileSync(join(configDir || join(homedir(), '.claude'), '.credentials.json'), 'utf8'))
    const oauth = credentials?.claudeAiOauth
    const token = oauth?.accessToken
    if (typeof token !== 'string' || !token) return { limits: cachedLimits }
    if (typeof oauth?.expiresAt === 'number' && Number.isFinite(oauth.expiresAt) && oauth.expiresAt <= now) {
      const hasValidRefresh = typeof oauth?.refreshToken === 'string' && oauth.refreshToken.length > 0
        && !(typeof oauth?.refreshTokenExpiresAt === 'number' && Number.isFinite(oauth.refreshTokenExpiresAt) && oauth.refreshTokenExpiresAt <= now)
      if (hasValidRefresh) {
        // Access token is just awaiting auto-refresh on the next Claude CLI run; session is still valid.
        return { limits: cachedLimits }
      }
      const healthError: AccountHealthError = {
        kind: 'auth',
        message: 'Claude session expired. Sign in again.',
        at: now,
      }
      return { limits: cachedLimits, healthError }
    }
    const res = await fetch('https://api.anthropic.com/api/oauth/usage', {
      headers: {
        Authorization: `Bearer ${token}`,
        'anthropic-beta': 'oauth-2025-04-20',
        'User-Agent': 'claude-code/2.1',
      },
      signal: AbortSignal.timeout(4000),
      redirect: 'error',
    })
    if (res.status === 429) {
      const retrySec = Number(res.headers.get('retry-after'))
      const waitMs = Number.isFinite(retrySec) && retrySec > 0 ? Math.max(retrySec * 1000, 30 * 60 * 1000) : 30 * 60 * 1000
      // Only the usage endpoint is throttled; the CLI itself still works, so this is not a health error.
      saveLimitsEntry(cacheKey, { limits: cachedLimits, rateLimited: true, nextFetchAfter: now + waitMs })
      return { limits: cachedLimits }
    }
    if (res.status === 401 || res.status === 403) {
      const healthError: AccountHealthError = {
        kind: 'auth',
        message: `Claude OAuth rejected (${res.status}). Sign in again.`,
        at: now,
      }
      saveLimitsEntry(cacheKey, { limits: cachedLimits, healthError, nextFetchAfter: now + 5 * 60 * 1000 })
      return { limits: cachedLimits, healthError }
    }
    if (!res.ok) {
      saveLimitsEntry(cacheKey, { limits: cachedLimits, nextFetchAfter: now + 5 * 60 * 1000 })
      return { limits: cachedLimits }
    }
    const usage = await res.json()
    const p = usageWindow(usage?.five_hour, 300)
    const s = usageWindow(usage?.seven_day, 10080)
    const limits = normalizeLimits((p || s) ? { at: now, p, s } : cachedLimits, now)
    clearAccountHealthEntry(`claude:${accountId}`)
    saveLimitsEntry(cacheKey, { limits, nextFetchAfter: now + 15 * 60 * 1000 })
    return { limits }
  } catch {
    // Usage is optional even when the CLI reports a signed-in account.
    return { limits: cachedLimits }
  }
}

function readClaudeSubscription(configDir?: string): Pick<ClaudeAccountInfo, 'subscriptionUntil' | 'subscriptionEstimated'> {
  const dirs = configDir ? [configDir] : [join(homedir(), '.claude'), homedir()]
  for (const dir of dirs) {
    try {
      const { oauthAccount } = JSON.parse(readFileSync(join(dir, '.claude.json'), 'utf8'))
      const trial = parseSubscriptionDate(oauthAccount?.claudeCodeTrialEndsAt)
      if (trial && trial.getTime() > Date.now()) return { subscriptionUntil: trial.toISOString(), subscriptionEstimated: false }
      const renewal = parseSubscriptionDate(oauthAccount?.subscriptionCreatedAt)
      if (!renewal) continue
      const day = renewal.getUTCDate()
      const now = Date.now()
      while (renewal.getTime() <= now) {
        // Anchor each month to the original day, even after a shorter month.
        renewal.setUTCMonth(renewal.getUTCMonth() + 2, 0)
        renewal.setUTCDate(Math.min(day, renewal.getUTCDate()))
      }
      return { subscriptionUntil: renewal.toISOString(), subscriptionEstimated: true }
    } catch {
      // Subscription metadata is optional.
    }
  }
  return {}
}

export function probeClaudeCliStatus(configDir?: string, accountId = 'default', force = false): Promise<Probe> {
  return new Promise(resolve => {
    execFile('claude', ['auth', 'status'], {
      shell: process.platform === 'win32', timeout: 6000, windowsHide: true, env: profileEnv(configDir),
    }, async (err, stdout, stderr) => {
      if (err?.code === 'ENOENT' || err?.code === 127 || err?.code === 9009) return resolve({ status: 'missing' })
      try {
        const parsed = JSON.parse(stdout)
        if (parsed?.loggedIn === true) {
          const { email, planTier, subscriptionType, authMethod } = parsed
          const [{ limits, healthError }] = await Promise.all([
            fetchClaudeLimits(configDir, accountId, force),
            fetchClaudeRemoteModels(configDir, force),
          ])
          const account = { email, plan: planTier || subscriptionType, authMethod, ...readClaudeSubscription(configDir) }
          return resolve({ status: 'ok', account, limits, healthError })
        }
        if (parsed?.loggedIn === false) return resolve({ status: 'login' })
      } catch {}
      const missing = err && /'claude' is not recognized|not found/i.test(`${stderr}\n${stdout}`)
      resolve({ status: missing ? 'missing' : 'unknown' })
    })
  })
}

export async function probeAllClaudeAccounts(force = false): Promise<AccountProbes> {
  const { activeId, accounts } = readClaudeAccountsStore()
  const probes = await Promise.all(accounts.map(async account => {
    const probed = await probeClaudeCliStatus(account.configDir, account.id, force)
    const email = probed.account?.email?.trim()
    if (email && email !== account.lastEmail) {
      try {
        editAccounts(store => {
          const target = store.accounts.find(a => a.id === account.id)
          if (!target || target.lastEmail === email) return { ok: false }
          target.lastEmail = email
          return { ok: true }
        })
      } catch {}
    }
    return { account, probed }
  }))
  // Read after the probes, which clear the health entries of recovered accounts.
  const healthMap = readAccountHealthMap()
  const slots = probes.map(({ account, probed }) => {
    const rememberedAccount = probed.account?.email
      ? probed.account
      : (account.lastEmail ? { ...(probed.account || {}), email: account.lastEmail } : probed.account)
    const healthError = probed.healthError ?? recentAccountHealth(healthMap[`claude:${account.id}`])
    return {
      ...account, locked: !!account.locked, isDefault: account.id === 'default', isActive: account.id === activeId,
      ...probed, account: rememberedAccount, healthError,
    }
  })
  return { activeId, slots }
}

export function toPublicClaudeState(cfg: ClaudeCliConfig, probe?: Probe, accounts?: AccountProbes): ClaudeCliPublicState {
  const active = accounts?.slots.find(slot => slot.id === accounts.activeId)
  const current = active ?? probe
  return {
    ...cfg, status: current?.status ?? 'unknown', account: current?.account, limits: current?.limits,
    healthError: current?.healthError,
    ...(accounts && { accounts: accounts.slots, activeAccountId: accounts.activeId }),
    catalogModels: readClaudeModelCatalog(active?.configDir, cfg.routing),
  }
}

export function runClaudeLogout(configDir?: string, accountId = 'default'): Promise<{ ok: boolean; message: string }> {
  return new Promise(resolve => {
    execFile('claude', ['auth', 'logout'], {
      shell: process.platform === 'win32', timeout: 10000, windowsHide: true, env: profileEnv(configDir),
    }, err => {
      if (err) return resolve({ ok: false, message: 'Claude logout failed.' })
      clearClaudeAccountCaches(accountId, configDir)
      resolve({ ok: true, message: 'Signed out of Claude.' })
    })
  })
}

export function startClaudeLogin(configDir?: string, onExit?: () => void): Promise<{ ok: boolean; message: string }> {
  return new Promise(resolve => {
    const child = spawn('claude', ['auth', 'login'], {
      shell: process.platform === 'win32', detached: true, stdio: 'ignore', windowsHide: true, env: profileEnv(configDir),
    })
    child.once('error', () => resolve({ ok: false, message: 'Could not start Claude login.' }))
    if (onExit) child.once('exit', onExit)
    child.once('spawn', () => {
      child.unref()
      resolve({ ok: true, message: 'Opening Claude login...' })
    })
  })
}
