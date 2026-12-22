import { ChildProcess, execFile, spawn } from 'node:child_process'
import { Stats, closeSync, mkdirSync, openSync, readFileSync, readSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { HOST_STRINGS, Lang } from './i18n'
import { CodexLimits, CodexProfileConfig, DATA_DIR, LEDGER_PATH, readCodexAccountsStore, rememberCodexAccountEmail } from './state'
import { parseSubscriptionDate } from './subscription-date'

export type CodexCliStatus = 'ok' | 'login' | 'missing' | 'unknown'

export type AccountHealthError = {
  kind: 'auth' | 'expired' | 'quota' | 'error'
  message: string
  at: number
}

declare module './state' {
  interface CodexLimits {
    authError?: AccountHealthError
    live?: boolean
  }
}

const HEALTH_PATH = join(DATA_DIR, 'account-health.json')

function isHealthError(value: unknown): value is AccountHealthError {
  const issue = value as Partial<AccountHealthError> | null
  return !!issue && ['auth', 'expired', 'quota', 'error'].includes(issue.kind ?? '') &&
    typeof issue.message === 'string' && Number.isFinite(issue.at)
}

function readHealthFile(): Record<string, unknown> {
  try {
    const map = JSON.parse(readFileSync(HEALTH_PATH, 'utf8'))
    if (!map || typeof map !== 'object' || Array.isArray(map)) throw new Error('Invalid account health map')
    return map
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}
    throw error
  }
}

export function readAccountHealthMap(): Record<string, AccountHealthError> {
  try {
    const entries = Object.entries(readHealthFile())
    return Object.fromEntries(entries.filter((entry): entry is [string, AccountHealthError] => isHealthError(entry[1])))
  } catch { return {} }
}

export function recentAccountHealth(issue?: AccountHealthError): AccountHealthError | undefined {
  if (!issue) return
  const age = Date.now() - issue.at
  return age >= 0 && age < 24 * 60 * 60 * 1000 ? issue : undefined
}

// Use the delegates' exclusive staging file so concurrent probes preserve other accounts.
function updateAccountHealthEntry(key: string, issue?: AccountHealthError): void {
  const lock = HEALTH_PATH + '.lock'
  try {
    if (!issue && !Object.hasOwn(readHealthFile(), key)) return
    mkdirSync(DATA_DIR, { recursive: true })
    writeFileSync(lock, '', { flag: 'wx', mode: 0o600 })
    try {
      const map = readHealthFile()
      if (issue) map[key] = issue
      else delete map[key]
      writeFileSync(lock, JSON.stringify(map) + '\n', 'utf8')
      renameSync(lock, HEALTH_PATH)
    } catch { unlinkSync(lock) }
  } catch { /* Health tracking must not interrupt CLI probes. */ }
}

export function clearAccountHealthEntry(key: string): void {
  updateAccountHealthEntry(key)
}

export function probeAccountHealth(key: string, issue?: AccountHealthError, live?: boolean): AccountHealthError | undefined {
  if (issue) updateAccountHealthEntry(key, issue)
  else if (live) clearAccountHealthEntry(key)
  else return recentAccountHealth(readAccountHealthMap()[key])
  return issue
}

function clearCodexHealth(codexHome?: string): void {
  const profile = readCodexAccountsStore().accounts.find(a => a.codexHome === (codexHome || ''))
  if (profile) clearAccountHealthEntry(`codex:${profile.id}`)
}

export interface CodexAccountInfo {
  email?: string
  name?: string
  plan?: string
  subscriptionUntil?: string
  authMode?: string
  accountId?: string
}

export interface CodexAccountSlot {
  id: string
  label: string
  codexHome: string
  isDefault: boolean
  isActive: boolean
  locked: boolean
  status: CodexCliStatus
  account: CodexAccountInfo
  limits: CodexLimits
  healthError?: AccountHealthError
}

export interface AgyBucket {
  id: string
  label: string
  group: string
  remainingPct: number
  resetsAt: number // 0 = chưa bắt đầu tính (ví dụ năm 1970)
}

export interface AgyLimits {
  at: number
  buckets: AgyBucket[]
  error?: string
}

export interface TokenRow {
  model: string
  calls: number
  input: number
  fresh: number
  cached: number
  output: number
  reasoning: number
}

const NO_CODEX_LIMITS: CodexLimits = { at: 0, plan: '' }
const LEDGER_CHUNK_SIZE = 64 * 1024

export type RecentCall = {
  ts: string
  session: string
  tier: string
  model: string
  task: string
  account: string
  fresh: number
  cached: number
  ms: number
  ok: boolean
  mode: string
}

function parseRecentCall(line: Buffer): RecentCall | undefined {
  try {
    const call = JSON.parse(line.toString('utf8'))
    if (typeof call?.ts !== 'string' || typeof call.model !== 'string') return
    const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : 0
    const string = (value: unknown, fallback = '') => typeof value === 'string' ? value : fallback
    const cached = number(call.cached)
    return {
      ts: call.ts, session: string(call.session), tier: string(call.tier), model: call.model,
      task: string(call.task), account: string(call.account, 'default'),
      fresh: Math.max(0, number(call.input) - cached) + number(call.output), cached,
      ms: number(call.ms), ok: call.ok !== false, mode: string(call.mode),
    }
  } catch { return undefined }
}

let recentCache: { path: string; size: number; mtimeMs: number; limit: number; calls: RecentCall[] } | undefined

export function readRecentCalls(limit = 10, stat?: Stats): RecentCall[] {
  const calls: RecentCall[] = []
  limit = Math.floor(limit)
  if (!(limit > 0)) return calls
  let fd: number | undefined
  try {
    const { size, mtimeMs } = stat ?? statSync(LEDGER_PATH)
    if (recentCache?.path === LEDGER_PATH && recentCache.size === size &&
        recentCache.mtimeMs === mtimeMs && recentCache.limit === limit) return recentCache.calls
    fd = openSync(LEDGER_PATH, 'r')
    let position = size
    let carry: Buffer = Buffer.alloc(0)
    while (position > 0 && calls.length < limit) {
      const chunk = Buffer.allocUnsafe(Math.min(position, LEDGER_CHUNK_SIZE))
      position -= chunk.length
      const count = readSync(fd, chunk, 0, chunk.length, position)
      if (count !== chunk.length) return calls
      // Keep split UTF-8 characters intact until a complete line is available.
      const data: Buffer = carry.length ? Buffer.concat([chunk, carry]) : chunk
      let end = data.length
      while (end > 0 && calls.length < limit) {
        const newline = data.lastIndexOf(10, end - 1)
        if (newline < 0 && position > 0) break
        if (newline + 1 < end) {
          const call = parseRecentCall(data.subarray(newline + 1, end))
          if (call) calls.push(call)
        }
        end = Math.max(0, newline)
      }
      carry = data.subarray(0, end)
    }
    recentCache = { path: LEDGER_PATH, size, mtimeMs, limit, calls }
  } catch { /* The ledger may not exist yet. */ }
  finally { if (fd !== undefined) closeSync(fd) }
  return calls
}

function envWithCodexHome(codexHome?: string): NodeJS.ProcessEnv {
  if (!codexHome) return process.env
  return { ...process.env, CODEX_HOME: codexHome }
}

function runExecFile(cmd: string, args: string[], timeoutMs = 15000, codexHome?: string): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(cmd, args, { encoding: 'utf8', timeout: timeoutMs, windowsHide: true, maxBuffer: 2 * 1024 * 1024, env: envWithCodexHome(codexHome) }, (err, stdout, stderr) => {
      if (err) {
        const code = typeof (err as NodeJS.ErrnoException & { code?: number | string }).code === 'number'
          ? Number((err as NodeJS.ErrnoException & { code?: number }).code)
          : 1
        resolve({ code, stdout: stdout || '', stderr: stderr || err.message })
        return
      }
      resolve({ code: 0, stdout: stdout || '', stderr: stderr || '' })
    })
  })
}

export async function checkCodexStatus(pluginBinDir: string, codexHome?: string): Promise<CodexCliStatus> {
  const script = join(pluginBinDir, 'codex-status.mjs')
  const r = await runExecFile(process.execPath, [script], 20000, codexHome)
  const word = r.stdout.trim()
  if (word === 'ok' || word === 'login' || word === 'missing') return word
  return 'unknown'
}

export function readCodexAccount(codexHome?: string): CodexAccountInfo {
  try {
    const authPath = join(codexHome || join(homedir(), '.codex'), 'auth.json')
    const raw = readFileSync(authPath, 'utf8')
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const authMode = typeof parsed.auth_mode === 'string' ? parsed.auth_mode : undefined
    const tokens = (parsed.tokens && typeof parsed.tokens === 'object')
      ? (parsed.tokens as Record<string, unknown>)
      : undefined
    const idToken = typeof tokens?.id_token === 'string'
      ? tokens.id_token
      : (typeof parsed.id_token === 'string' ? parsed.id_token : '')
    const accountId = typeof tokens?.account_id === 'string'
      ? tokens.account_id
      : undefined

    if (idToken) {
      const parts = idToken.split('.')
      if (parts.length >= 2) {
        const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
        const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4))
        const payload = JSON.parse(Buffer.from(b64 + pad, 'base64').toString('utf8')) as Record<string, unknown>
        const email = typeof payload.email === 'string' ? payload.email.trim() : undefined
        const name = typeof payload.name === 'string' ? payload.name.trim() : undefined
        const authClaim = payload['https://api.openai.com/auth']
        const claimObj = authClaim && typeof authClaim === 'object' ? (authClaim as Record<string, unknown>) : undefined
        const plan = typeof claimObj?.chatgpt_plan_type === 'string'
          ? String(claimObj.chatgpt_plan_type).trim()
          : undefined
        const acctId = accountId || (typeof claimObj?.chatgpt_account_id === 'string' ? String(claimObj.chatgpt_account_id).trim() : undefined)
        const until = claimObj?.chatgpt_subscription_active_until
        const subscriptionUntil = typeof until === 'string' && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(until) && parseSubscriptionDate(until)
          ? until : undefined
        return { email, name, plan, authMode, accountId: acctId, subscriptionUntil }
      }
    }

    if (authMode === 'apikey' || Boolean(parsed.OPENAI_API_KEY)) {
      return { authMode: 'apikey' }
    }
    return { authMode, accountId }
  } catch {
    return {}
  }
}

export interface LoginHandle {
  cancel: () => void
  done: Promise<{ ok: boolean; cancelled: boolean; message: string }>
}

const URL_RE = /https?:\/\/[^\s"'<>()]+/g

export function startCodexLogin(onUrl: (url: string) => void, lang: Lang = 'en', codexHome?: string): LoginHandle {
  const t = HOST_STRINGS[lang]
  const isWin = process.platform === 'win32'
  let child: ChildProcess | undefined
  let cancelled = false
  let foundUrl = ''
  let output = ''

  const done = new Promise<{ ok: boolean; cancelled: boolean; message: string }>((resolve) => {
    try {
      child = spawn('codex', ['login'], {
        shell: isWin,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
        env: envWithCodexHome(codexHome),
      })
    } catch (e) {
      resolve({
        ok: false,
        cancelled: false,
        message: t.loginSpawnErr(e instanceof Error ? e.message : String(e)),
      })
      return
    }

    const inspectChunk = (chunk: string) => {
      output += chunk
      const matches = chunk.match(URL_RE)
      if (matches) {
        for (const raw of matches) {
          const clean = raw.replace(/[.,;:!?]+$/, '')
          // Prefer auth/oauth URL over localhost callback URL
          if (!foundUrl || (!clean.includes('localhost') && !clean.includes('127.0.0.1') && (foundUrl.includes('localhost') || foundUrl.includes('127.0.0.1')))) {
            foundUrl = clean
            onUrl(clean)
          }
        }
      }
    }

    child.stdout?.setEncoding('utf8')
    child.stderr?.setEncoding('utf8')
    child.stdout?.on('data', inspectChunk)
    child.stderr?.on('data', inspectChunk)

    child.on('error', (err) => {
      resolve({
        ok: false,
        cancelled,
        message: t.loginRunErr(err.message),
      })
    })

    child.on('close', (code) => {
      if (cancelled) {
        resolve({ ok: false, cancelled: true, message: t.loginCancelled })
        return
      }
      if (code === 0) {
        clearCodexHealth(codexHome)
        resolve({ ok: true, cancelled: false, message: t.loginSuccess })
        return
      }
      const tail = output.trim().split('\n').slice(-2).join(' ').trim()
      resolve({
        ok: false,
        cancelled: false,
        message: tail ? t.loginFailMsg(tail) : t.loginFailCode(code ?? 1),
      })
    })
  })

  return {
    cancel: () => {
      cancelled = true
      if (child && !child.killed) {
        try {
          if (isWin && child.pid) {
            execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {})
          } else {
            child.kill()
          }
        } catch {
          // ignore
        }
      }
    },
    done,
  }
}

export async function runCodexLogout(lang: Lang = 'en', codexHome?: string): Promise<{ ok: boolean; message: string }> {
  const t = HOST_STRINGS[lang]
  const isWin = process.platform === 'win32'
  return new Promise((resolve) => {
    const child = spawn('codex', ['logout'], {
      shell: isWin,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      env: envWithCodexHome(codexHome),
    })
    let text = ''
    child.stdout?.setEncoding('utf8')
    child.stderr?.setEncoding('utf8')
    child.stdout?.on('data', (d) => (text += d))
    child.stderr?.on('data', (d) => (text += d))
    child.on('error', (err) => {
      resolve({ ok: false, message: t.logoutRunErr(err.message) })
    })
    child.on('close', (code) => {
      if (code === 0) {
        clearCodexHealth(codexHome)
        resolve({ ok: true, message: t.logoutSuccess })
      } else {
        const tail = text.trim().split('\n').slice(-2).join(' ').trim()
        resolve({ ok: false, message: tail || t.logoutFailCode(code ?? 1) })
      }
    })
  })
}

export async function checkCodexLimits(pluginBinDir: string, codexHome?: string): Promise<CodexLimits> {
  const script = join(pluginBinDir, 'codex-limits.mjs')
  const r = await runExecFile(process.execPath, [script], 15000, codexHome)
  try {
    const o = JSON.parse(r.stdout.trim() || '{}')
    if (o?.at || isHealthError(o?.authError) || o?.live === true) {
      const rc = o.resetCredits && typeof o.resetCredits === 'object' && typeof o.resetCredits.availableCount === 'number'
        ? (() => {
            const list = Array.isArray(o.resetCredits.expiresAtList)
              ? o.resetCredits.expiresAtList.filter((v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0)
              : []
            return {
              availableCount: Math.max(0, Math.floor(o.resetCredits.availableCount)),
              ...(typeof o.resetCredits.nextExpiresAt === 'number' && o.resetCredits.nextExpiresAt > 0
                ? { nextExpiresAt: o.resetCredits.nextExpiresAt }
                : {}),
              ...(list.length ? { expiresAtList: list } : {}),
            }
          })()
        : undefined
      return {
        at: Number(o.at) || 0,
        plan: String(o.plan || ''),
        p: o.p,
        s: o.s,
        ...(isHealthError(o.authError) ? { authError: o.authError } : {}),
        ...(typeof o.live === 'boolean' ? { live: o.live } : {}),
        ...(rc ? { resetCredits: rc } : {}),
      }
    }
  } catch {
    // ignore parse error
  }
  return NO_CODEX_LIMITS
}

export async function runCodexResetQuota(pluginBinDir: string, lang: Lang = 'en', codexHome?: string): Promise<{ ok: boolean; outcome?: string; message: string }> {
  const t = HOST_STRINGS[lang]
  const script = join(pluginBinDir, 'codex-reset.mjs')
  const r = await runExecFile(process.execPath, [script], 20000, codexHome)
  try {
    const o = JSON.parse(r.stdout.trim() || '{}')
    if (o && o.outcome === 'reset') return { ok: true, outcome: 'reset', message: t.resetSuccess }
    if (o && o.outcome === 'nothingToReset') return { ok: false, outcome: 'nothingToReset', message: t.resetNothing }
    if (o && o.outcome === 'noCredit') return { ok: false, outcome: 'noCredit', message: t.resetNoCredit }
    if (o && o.outcome === 'alreadyRedeemed') return { ok: false, outcome: 'alreadyRedeemed', message: t.resetAlready }
    const err = typeof o?.error === 'string' && o.error ? o.error : (r.stderr || r.stdout || '').trim()
    return { ok: false, message: t.resetFail(err) }
  } catch {
    const err = (r.stderr || r.stdout || `exit ${r.code}`).trim()
    return { ok: false, message: t.resetFail(err) }
  }
}

export async function probeAllCodexAccounts(pluginBinDir: string, includeStatus = true): Promise<{ activeId: string; slots: CodexAccountSlot[] }> {
  const store = readCodexAccountsStore()
  const slots = await Promise.all(
    store.accounts.map(async (prof: CodexProfileConfig): Promise<CodexAccountSlot> => {
      const home = prof.codexHome || undefined
      const rawAccount = readCodexAccount(home)
      if (rawAccount.email) rememberCodexAccountEmail(prof.id, rawAccount.email)
      const fallbackEmail = rawAccount.email || prof.lastEmail
      const account = fallbackEmail ? { ...rawAccount, email: fallbackEmail } : rawAccount
      const [status, limits] = await Promise.all([
        includeStatus
          ? checkCodexStatus(pluginBinDir, home)
          : Promise.resolve<CodexCliStatus>(rawAccount.email || rawAccount.authMode ? 'ok' : 'login'),
        checkCodexLimits(pluginBinDir, home),
      ])
      let healthError = probeAccountHealth(`codex:${prof.id}`, limits.authError, limits.live)
      // The local token's date goes stale after auto-renewal; a live response proves the plan is active.
      if (!healthError && !limits.live && account.subscriptionUntil && Date.parse(account.subscriptionUntil) <= Date.now()) {
        healthError = { kind: 'expired', message: 'Subscription expired', at: Date.now() }
      }
      return {
        id: prof.id,
        label: prof.label,
        codexHome: prof.codexHome,
        isDefault: prof.id === 'default',
        isActive: prof.id === store.activeId && !prof.locked,
        locked: Boolean(prof.locked),
        status: status === 'ok' && healthError?.kind === 'auth' ? 'login' : status,
        healthError,
        account: status === 'ok' ? account : (fallbackEmail ? { email: fallbackEmail, ...(account.subscriptionUntil ? { subscriptionUntil: account.subscriptionUntil } : {}) } : {}),
        limits: status === 'ok' ? limits : NO_CODEX_LIMITS,
      }
    }),
  )
  return { activeId: store.activeId, slots }
}

const BUCKET_META: Record<string, { group: string; label: string; order: number }> = {
  'gemini-5h': { group: 'Gemini', label: '5 giờ', order: 1 },
  'gemini-weekly': { group: 'Gemini', label: 'Tuần', order: 2 },
  '3p-5h': { group: 'Model bên thứ 3 (3P)', label: '5 giờ', order: 3 },
  '3p-weekly': { group: 'Model bên thứ 3 (3P)', label: 'Tuần', order: 4 },
}

function parseAgyUsageJson(raw: string): AgyBucket[] {
  const text = raw.trim()
  const jsonStart = text.indexOf('{')
  if (jsonStart < 0) return []
  const parsed = JSON.parse(text.slice(jsonStart))
  const groups =
    parsed?.command?.data?.groups ??
    parsed?.data?.groups ??
    parsed?.groups ??
    []

  const buckets: Array<AgyBucket & { order: number }> = []
  if (!Array.isArray(groups)) return []

  for (const g of groups) {
    const groupName = String(g?.name || g?.id || 'Khác')
    const list = Array.isArray(g?.buckets) ? g.buckets : []
    for (const b of list) {
      const id = String(b?.id || '')
      if (!id) continue
      const frac = typeof b?.remaining_fraction === 'number' ? b.remaining_fraction : NaN
      if (!Number.isFinite(frac)) continue
      const remainingPct = Math.max(0, Math.min(100, Math.round(frac * 100)))

      let resetsAt = 0
      if (typeof b?.reset_time === 'string' && b.reset_time) {
        const ms = Date.parse(b.reset_time)
        // reset_time có thể là năm 1970 khi hạn mức chưa bắt đầu tính
        if (Number.isFinite(ms) && new Date(ms).getUTCFullYear() >= 2000) {
          resetsAt = ms
        }
      }

      const meta = BUCKET_META[id]
      buckets.push({
        id,
        group: meta ? meta.group : groupName,
        label: meta ? meta.label : id,
        remainingPct,
        resetsAt,
        order: meta ? meta.order : 99,
      })
    }
  }

  buckets.sort((a, b) => a.order - b.order)
  return buckets.map(({ order: _order, ...rest }) => rest)
}

export async function checkAntigravityLimits(lang: Lang = 'en'): Promise<AgyLimits> {
  const t = HOST_STRINGS[lang]
  const candidates: string[] = []
  const fallbackExe = join(homedir(), '.gemini', 'bin', process.platform === 'win32' ? 'agy.exe' : 'agy')
  candidates.push('agy')
  candidates.push(fallbackExe)

  let lastErr = ''
  for (const bin of candidates) {
    const r = await runExecFile(bin, ['usage', '--json'], 15000)
    if (r.code === 0 && r.stdout.trim()) {
      try {
        const buckets = parseAgyUsageJson(r.stdout)
        if (buckets.length > 0) {
          return { at: Date.now(), buckets }
        }
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e)
      }
    } else {
      lastErr = (r.stderr || r.stdout || `exit ${r.code}`).trim()
    }
  }

  return {
    at: 0,
    buckets: [],
    error: t.agyReadErr(lastErr ? lastErr.split('\n')[0] : ''),
  }
}

function createLedgerCache(stat?: Stats) {
  return {
    stat,
    offset: 0,
    carry: '',
    decoder: new StringDecoder('utf8'),
    bySession: new Map<string, Map<string, TokenRow>>(),
    byModel: new Map<string, TokenRow>(),
    byAccount: new Map<string, TokenRow>(),
  }
}

let ledgerCache = createLedgerCache()

function parseLedgerLine(line: string): { session: string; account: string; row: TokenRow } | undefined {
  if (!line.startsWith('{')) return
  try {
    const o = JSON.parse(line)
    const input = typeof o.input === 'number' ? o.input : 0
    const cached = typeof o.cached === 'number' ? o.cached : 0
    const output = typeof o.output === 'number' ? o.output : 0
    const reasoning = typeof o.reasoning === 'number' ? o.reasoning : 0
    // Bỏ qua lần gọi lỗi trước khi tiêu tốn token nào
    if (o.ok === false && !input && !output) return
    return {
      session: typeof o.session === 'string' ? o.session : '',
      account: typeof o.account === 'string' && o.account.trim() ? o.account.trim() : 'default',
      row: {
        model: String(o.model || 'unknown'),
        calls: 1,
        input,
        fresh: Math.max(0, input - cached) + output,
        cached,
        output,
        reasoning,
      },
    }
  } catch {
    // ignore malformed line
  }
}

function addTokenRow(byModel: Map<string, TokenRow>, entry: TokenRow): void {
  const model = entry.model
  const row = byModel.get(model) ?? { model, calls: 0, input: 0, fresh: 0, cached: 0, output: 0, reasoning: 0 }
  row.calls += entry.calls
  row.input += entry.input
  row.fresh += entry.fresh
  row.cached += entry.cached
  row.output += entry.output
  row.reasoning += entry.reasoning
  byModel.set(model, row)
}

function updateLedgerCache(): boolean {
  let fd: number | undefined
  try {
    const stat = statSync(LEDGER_PATH)
    const previous = ledgerCache.stat
    if (previous && (stat.size < previous.size || stat.dev !== previous.dev || stat.ino !== previous.ino ||
      (stat.size === previous.size && stat.mtimeMs !== previous.mtimeMs))) {
      ledgerCache = createLedgerCache(stat)
    }
    ledgerCache.stat = stat
    if (stat.size === ledgerCache.offset) return true

    fd = openSync(LEDGER_PATH, 'r')
    const buffer = Buffer.allocUnsafe(Math.min(LEDGER_CHUNK_SIZE, stat.size - ledgerCache.offset))
    while (ledgerCache.offset < stat.size) {
      const count = readSync(fd, buffer, 0, Math.min(buffer.length, stat.size - ledgerCache.offset), ledgerCache.offset)
      if (count === 0) break
      ledgerCache.offset += count
      const lines = (ledgerCache.carry + ledgerCache.decoder.write(buffer.subarray(0, count))).split('\n')
      ledgerCache.carry = lines.pop() ?? ''
      for (const line of lines) {
        const entry = parseLedgerLine(line)
        if (!entry) continue
        let sessionModels = ledgerCache.bySession.get(entry.session)
        if (!sessionModels) {
          sessionModels = new Map()
          ledgerCache.bySession.set(entry.session, sessionModels)
        }
        addTokenRow(sessionModels, entry.row)
        addTokenRow(ledgerCache.byModel, entry.row)
        addTokenRow(ledgerCache.byAccount, { ...entry.row, model: entry.account })
      }
    }
    return true
  } catch {
    ledgerCache = createLedgerCache()
    recentCache = undefined
    return false
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd) } catch {}
    }
  }
}

export interface LedgerSummary {
  rows: TokenRow[]
  totalInput: number
  totalFresh: number
  totalCached: number
  totalOutput: number
  totalReasoning: number
  totalCalls: number
}

function summarizeRows(rows: TokenRow[]): LedgerSummary {
  let totalInput = 0
  let totalFresh = 0
  let totalCached = 0
  let totalOutput = 0
  let totalReasoning = 0
  let totalCalls = 0
  for (const r of rows) {
    totalInput += r.input
    totalFresh += r.fresh
    totalCached += r.cached
    totalOutput += r.output
    totalReasoning += r.reasoning
    totalCalls += r.calls
  }
  return { rows, totalInput, totalFresh, totalCached, totalOutput, totalReasoning, totalCalls }
}

export function readCodexLedger(sessionFilter?: string) {
  return updateLedgerCache() ? summarizeModels(sessionFilter) : summarizeRows([])
}

function summarizeModels(sessionFilter?: string) {
  const cachedModels = sessionFilter ? ledgerCache.bySession.get(sessionFilter) : ledgerCache.byModel
  const byModel = new Map<string, TokenRow>()
  for (const row of cachedModels?.values() ?? []) addTokenRow(byModel, row)

  // Count a valid final record without a newline provisionally until the line is complete.
  const pending = parseLedgerLine(ledgerCache.carry)
  if (pending && (!sessionFilter || pending.session === sessionFilter)) {
    addTokenRow(byModel, pending.row)
  }

  const rows = [...byModel.values()].sort((a, b) => (b.input + b.output) - (a.input + a.output))
  return summarizeRows(rows)
}

export function readCodexLedgerByAccount() {
  return updateLedgerCache() ? summarizeAccounts() : summarizeRows([])
}

function summarizeAccounts() {
  const store = readCodexAccountsStore()
  const labelMap = new Map<string, string>()
  labelMap.set('bee-api', 'Bee API')
  labelMap.set('openai-api', 'OpenAI API')
  labelMap.set('claude-api', 'Claude API')
  store.accounts.forEach((a, idx) => {
    const info = readCodexAccount(a.codexHome || undefined)
    const shortEmail = info.email ? info.email.split('@')[0] : ''
    labelMap.set(a.id, shortEmail ? `#${idx + 1} · ${shortEmail}` : `#${idx + 1}`)
  })

  const byAcc = new Map<string, TokenRow>()
  for (const row of ledgerCache.byAccount.values()) {
    addTokenRow(byAcc, { ...row, model: labelMap.get(row.model) || row.model })
  }
  const pending = parseLedgerLine(ledgerCache.carry)
  if (pending) {
    addTokenRow(byAcc, { ...pending.row, model: labelMap.get(pending.account) || pending.account })
  }

  const rows = [...byAcc.values()].sort((a, b) => (b.input + b.output) - (a.input + a.output))
  return summarizeRows(rows)
}

// The Account tab groups all accounts, regardless of which account is active.
export function readLedgerAllScopes(sessionId?: string, _accountId?: string) {
  if (!updateLedgerCache()) {
    return { session: summarizeRows([]), account: summarizeRows([]), all: summarizeRows([]) }
  }
  const all = summarizeModels()
  return { session: sessionId ? summarizeModels(sessionId) : all, account: summarizeAccounts(), all }
}

export function readPanelLedger(sessionId: string, accountId: string, scope: 'session' | 'account' | 'all' | 'history') {
  const tokensByScope = readLedgerAllScopes(sessionId, accountId)
  const tokens = tokensByScope[scope === 'history' ? 'all' : scope]
  // Reuse the same file metadata for history, including when the ledger is missing.
  const recentCalls = ledgerCache.stat ? readRecentCalls(10, ledgerCache.stat) : []
  return { tokensByScope, tokens, ledger: tokens, recentCalls }
}
