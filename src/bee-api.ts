import { randomUUID } from 'node:crypto'
import {
  closeSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { type BeeModelRouting, DEFAULT_BEE_ROUTING, mapRouting } from './routing'
import { DATA_DIR } from './state'

export const DEFAULT_BEE_BASE_URL = 'https://platform.beeknoee.com/api/v1'
export const BEE_API_PATH = join(DATA_DIR, 'bee-api.json')
export const API_PATHS = {
  bee: BEE_API_PATH,
  openai: join(DATA_DIR, 'openai-api.json'),
  claude: join(DATA_DIR, 'claude-api.json'),
} as const

export type BeeApiMode = 'off' | 'fallback' | 'primary'

export interface BeeApiConfig {
  routing?: BeeModelRouting
  mode: BeeApiMode | 'priority'
  baseUrl: string
  apiKey: string
  models: string[]
  activeModel: string
  showCard: boolean
}

export interface BeeAccountInfo {
  email?: string
  name?: string
  plan?: string
  planExpiresAt?: string | null
  totalVND?: number
  realVND?: number
  bonusVND?: number
  last7DaysCostVND?: number
  totalCostVND?: number
  totalRequests?: number
  at: number
  error?: string
}

export interface BeeApiPublicState {
  routing: BeeModelRouting
  mode: BeeApiMode
  baseUrl: string
  hasApiKey: boolean
  maskedKey: string
  models: string[]
  activeModel: string
  showCard: boolean
  account?: BeeAccountInfo
  catalogModels?: string[]
}

export interface BeeTestResult {
  at: number
  ok: boolean
  baseUrl: string
  account?: BeeAccountInfo
  catalogCount?: number
  error?: string
}

type UpdateResult = { ok: boolean; config: BeeApiConfig; error?: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isMode(value: unknown): value is BeeApiConfig['mode'] {
  return value === 'off' || value === 'fallback' || value === 'primary' || value === 'priority'
}

export function normalizeBaseUrl(url?: string): string {
  const value = url?.trim().replace(/\/+$/, '') ?? ''
  if (!/^https?:\/\//i.test(value)) return DEFAULT_BEE_BASE_URL
  try {
    new URL(value)
    return value
  } catch {
    return DEFAULT_BEE_BASE_URL
  }
}

export function maskApiKey(key: string): string {
  if (!key) return ''
  if (key.length <= 6) return '****************'
  return `${key.slice(0, 6)}********************`
}

export function normalizeBeeRouting(value: unknown, fallback = DEFAULT_BEE_ROUTING): BeeModelRouting {
  const routing = isRecord(value) ? value : {}
  return mapRouting((mode, tier) => {
    const tiers = routing[mode]
    const model = isRecord(tiers) ? tiers[tier] : undefined
    if (model === undefined) return fallback[mode][tier]
    return typeof model === 'string' ? model.trim() : ''
  })
}

function normalizeConfig(value: unknown): BeeApiConfig {
  const raw = isRecord(value) ? value : {}
  const ids = new Set<string>()
  if (Array.isArray(raw.models)) {
    for (const item of raw.models) {
      if (typeof item === 'string' && item.trim()) ids.add(item.trim())
    }
  }

  const models = [...ids]
  const active = typeof raw.activeModel === 'string' ? raw.activeModel.trim() : ''
  return {
    mode: isMode(raw.mode) ? raw.mode : 'off',
    baseUrl: normalizeBaseUrl(typeof raw.baseUrl === 'string' ? raw.baseUrl : undefined),
    apiKey: typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '',
    models,
    activeModel: ids.has(active) ? active : models[0] ?? '',
    routing: normalizeBeeRouting(raw.routing),
    showCard: raw.showCard !== false,
  }
}

export function readBeeApiConfig(): BeeApiConfig {
  try {
    return normalizeConfig(JSON.parse(readFileSync(BEE_API_PATH, 'utf8')))
  } catch {
    return normalizeConfig(undefined)
  }
}

export function writeBeeApiConfig(cfg: BeeApiConfig): void {
  writeApiConfig(BEE_API_PATH, normalizeConfig(cfg))
}

// Bee's existing UI uses "primary". Both spellings claim the same priority slot.
export function writeApiConfig(path: string, config: { mode: string }): void {
  mkdirSync(DATA_DIR, { recursive: true })
  // Desktop and IDE can promote different providers concurrently. Serialize
  // the entire demotion + promotion, not just the individual file renames.
  const lock = join(DATA_DIR, 'api-settings.lock')
  const deadline = Date.now() + 2000
  for (;;) {
    try {
      writeFileSync(lock, String(process.pid), { flag: 'wx', mode: 0o600 })
      break
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || Date.now() >= deadline) throw error
      try {
        const owner = Number(readFileSync(lock, 'utf8'))
        if (Number.isSafeInteger(owner) && owner > 0) {
          try { process.kill(owner, 0) } catch (err) {
            if ((err as NodeJS.ErrnoException).code === 'ESRCH' && readFileSync(lock, 'utf8') === String(owner)) unlinkSync(lock)
          }
        }
      } catch { /* Another writer may already have released the lock. */ }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
    }
  }
  try { writeApiConfigLocked(path, config) } finally { unlinkSync(lock) }
}

function writeApiConfigLocked(path: string, config: { mode: string }): void {
  if (config.mode === 'priority' || config.mode === 'primary') {
    for (const other of Object.values(API_PATHS)) {
      if (other === path) continue
      let stored: unknown
      try {
        stored = JSON.parse(readFileSync(other, 'utf8').replace(/^\uFEFF/, ''))
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT' || error instanceof SyntaxError) continue
        throw error
      }
      if (isRecord(stored) && (stored.mode === 'priority' || stored.mode === 'primary')) {
        writeApiConfigLocked(other, { ...stored, mode: 'fallback' })
      }
    }
  }
  const contents = `${JSON.stringify(config, null, 2)}\n`
  const tempPath = `${path}.${randomUUID()}.tmp`
  const fd = openSync(tempPath, 'wx', process.platform === 'win32' ? undefined : 0o600)
  try {
    try {
      writeFileSync(fd, contents, 'utf8')
    } finally {
      closeSync(fd)
    }
    renameSync(tempPath, path)
  } catch (error) {
    try {
      unlinkSync(tempPath)
    } catch {
      // Preserve the original write error.
    }
    throw error
  }
}

export function toPublicBeeState(
  cfg: BeeApiConfig,
  account?: BeeAccountInfo,
  catalogModels?: string[],
): BeeApiPublicState {
  return {
    mode: cfg.mode === 'priority' ? 'primary' : cfg.mode,
    baseUrl: cfg.baseUrl,
    hasApiKey: Boolean(cfg.apiKey),
    maskedKey: maskApiKey(cfg.apiKey),
    models: [...cfg.models],
    activeModel: cfg.activeModel,
    routing: normalizeBeeRouting(cfg.routing),
    showCard: cfg.showCard !== false,
    ...(account && { account }),
    ...(catalogModels && { catalogModels: [...catalogModels] }),
  }
}

function saveUpdate(previous: BeeApiConfig, config: BeeApiConfig): UpdateResult {
  try {
    writeBeeApiConfig(config)
    return { ok: true, config }
  } catch {
    return { ok: false, config: previous, error: 'Could not save Bee API settings' }
  }
}

export function updateBeeApiSettings(patch: {
  baseUrl?: string
  apiKey?: string
  mode?: BeeApiConfig['mode']
}): UpdateResult {
  const previous = readBeeApiConfig()
  const config = { ...previous }
  if (patch.baseUrl !== undefined) config.baseUrl = normalizeBaseUrl(patch.baseUrl)
  if (isMode(patch.mode)) config.mode = patch.mode

  const key = patch.apiKey?.trim()
  if (key && key !== previous.apiKey) {
    config.apiKey = key
    config.showCard = true
    if (config.mode === 'off' && patch.mode !== 'off') config.mode = 'fallback'
  }
  return saveUpdate(previous, config)
}

export function setBeeShowCard(show: boolean): BeeApiConfig {
  const config = readBeeApiConfig()
  const next = Boolean(show)
  if (config.showCard !== next) {
    config.showCard = next
    writeBeeApiConfig(config)
  }
  return config
}

export function clearBeeApiKey(): BeeApiConfig {
  const config = readBeeApiConfig()
  config.apiKey = ''
  config.mode = 'off'
  writeBeeApiConfig(config)
  return config
}

export function setBeeApiMode(mode: BeeApiConfig['mode']): BeeApiConfig {
  const config = readBeeApiConfig()
  if (isMode(mode) && (mode !== config.mode || mode === 'priority' || mode === 'primary')) {
    config.mode = mode
    writeBeeApiConfig(config)
  }
  return config
}

export function addBeeModel(modelId: string): UpdateResult {
  const config = readBeeApiConfig()
  const id = modelId.trim()
  if (!id || id.length > 120) {
    return { ok: false, config, error: 'Model ID must be 1 to 120 characters' }
  }

  const exists = config.models.includes(id)
  if (!exists && config.models.length >= 20) {
    return { ok: false, config, error: 'You can save up to 20 models' }
  }
  const wasEmpty = config.models.length === 0
  return saveUpdate(config, {
    ...config,
    models: exists ? config.models : [...config.models, id],
    activeModel: id,
    mode: wasEmpty && config.apiKey && config.mode === 'off' ? 'fallback' : config.mode,
  })
}

export function removeBeeModel(modelId: string): BeeApiConfig {
  const config = readBeeApiConfig()
  const id = modelId.trim()
  const routing = config.routing ?? DEFAULT_BEE_ROUTING
  const isRouted = Object.values(routing).some(tiers => Object.values(tiers).includes(id))
  if (id && (config.models.includes(id) || isRouted)) {
    config.models = config.models.filter((model) => model !== id)
    config.routing = mapRouting((mode, tier) => routing[mode][tier] === id ? '' : routing[mode][tier])
    if (config.activeModel === id) config.activeModel = config.models[0] ?? ''
    writeBeeApiConfig(config)
  }
  return config
}

export function selectBeeModel(modelId: string): BeeApiConfig {
  const config = readBeeApiConfig()
  const id = modelId.trim()
  if (config.models.includes(id) && config.activeModel !== id) {
    config.activeModel = id
    writeBeeApiConfig(config)
  }
  return config
}

export function saveBeeModelRouting(routing: Partial<BeeModelRouting>): BeeApiPublicState {
  const config = readBeeApiConfig()
  config.routing = normalizeBeeRouting(routing, config.routing)
  writeBeeApiConfig(config)
  return toPublicBeeState(config)
}

export function resetBeeModelRouting(): BeeApiPublicState {
  return saveBeeModelRouting(DEFAULT_BEE_ROUTING)
}

async function beeGet(
  cfg: BeeApiConfig,
  path: string,
  readJson: boolean,
): Promise<{ status: number; body?: unknown }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8_000)
  try {
    const response = await fetch(`${normalizeBaseUrl(cfg.baseUrl)}${path}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${cfg.apiKey}`, Accept: 'application/json' },
      redirect: 'manual',
      signal: controller.signal,
    })
    if (readJson && response.status === 200) {
      const body: unknown = await response.json()
      return { status: response.status, body }
    }
    return { status: response.status }
  } finally {
    clearTimeout(timer)
    controller.abort()
  }
}

function finiteAmount(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value !== 'string' || !value.trim()) return undefined
  const amount = Number(value.trim())
  return Number.isFinite(amount) ? amount : undefined
}

export async function fetchBeeAccountInfo(
  cfg: BeeApiConfig,
): Promise<BeeAccountInfo | undefined> {
  if (!cfg.apiKey) return undefined
  try {
    const [response, statsRes] = await Promise.all([
      beeGet(cfg, '/management/me', true),
      beeGet(cfg, '/management/usage/stats', true).catch(() => ({ status: 0, body: undefined })),
    ])
    if (response.status === 200) {
      const body = response.body
      if (!isRecord(body)) {
        return { at: Date.now(), error: 'Invalid account response' }
      }

      const account: BeeAccountInfo = { at: Date.now() }
      for (const field of ['email', 'name', 'plan', 'planExpiresAt'] as const) {
        const value = body[field]
        if (typeof value === 'string') account[field] = value
      }
      if (body.planExpiresAt === null) account.planExpiresAt = null
      if (isRecord(body.balance)) {
        for (const field of ['totalVND', 'realVND', 'bonusVND'] as const) {
          const amount = finiteAmount(body.balance[field])
          if (amount !== undefined) account[field] = amount
        }
      }
      if (statsRes.status === 200 && isRecord(statsRes.body)) {
        const s7 = finiteAmount(statsRes.body.last7DaysCostVND)
        const sTot = finiteAmount(statsRes.body.totalCostVND)
        const sReq = finiteAmount(statsRes.body.totalRequests)
        if (s7 !== undefined) account.last7DaysCostVND = s7
        if (sTot !== undefined) account.totalCostVND = sTot
        if (sReq !== undefined) account.totalRequests = sReq
      }
      return account
    }

    let status = response.status
    if (status === 404) {
      status = (await beeGet(cfg, '/models', false)).status
      if (status === 200) return { at: Date.now() }
    }
    const error = status === 401 || status === 403
      ? 'Invalid API key (401/403)'
      : `Bee API request failed (HTTP ${status})`
    return { at: Date.now(), error }
  } catch {
    return { at: Date.now(), error: 'Could not retrieve Bee account information' }
  }
}

export async function fetchBeeCatalogModels(cfg: BeeApiConfig): Promise<string[]> {
  if (!cfg.apiKey) return []
  try {
    const { body } = await beeGet(cfg, '/models', true)
    if (!isRecord(body) || !Array.isArray(body.data)) return []

    const ids = new Set<string>()
    for (const model of body.data) {
      if (isRecord(model) && typeof model.id === 'string') {
        const id = model.id.trim()
        if (id) ids.add(id)
      }
    }
    return [...ids].sort().slice(0, 200)
  } catch {
    return []
  }
}

export async function testBeeApiConnection(input: {
  baseUrl?: string
  apiKey?: string
}): Promise<{ result: BeeTestResult; catalog: string[] }> {
  const existing = readBeeApiConfig()
  const baseUrl = normalizeBaseUrl(input.baseUrl ?? existing.baseUrl)
  const apiKey = (input.apiKey?.trim() || existing.apiKey).trim()
  if (!apiKey) {
    return {
      result: { at: Date.now(), ok: false, baseUrl, error: 'Missing API key' },
      catalog: [],
    }
  }
  const probeCfg: BeeApiConfig = { ...existing, baseUrl, apiKey }
  const [account, catalog] = await Promise.all([
    fetchBeeAccountInfo(probeCfg),
    fetchBeeCatalogModels(probeCfg),
  ])
  if (!account || account.error) {
    return {
      result: {
        at: Date.now(),
        ok: false,
        baseUrl,
        account,
        error: account?.error || 'Could not verify API key',
      },
      catalog: [],
    }
  }
  return {
    result: {
      at: Date.now(),
      ok: true,
      baseUrl,
      account,
      catalogCount: catalog.length,
    },
    catalog,
  }
}
