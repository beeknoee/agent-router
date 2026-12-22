import { execFile } from 'node:child_process'
import { lstatSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { readBeeApiConfig } from './bee-api'
import { readClaudeAccountsStore, type ClaudeAccountInfo } from './claude-cli'
import { WEBVIEW_STRINGS, type Lang } from './i18n'
import { readAccountHealthMap, readCodexAccount, recentAccountHealth, type AccountHealthError } from './metrics'
import { readProviderApiConfig } from './provider-apis'
import { DATA_DIR, readCodexAccountsStore, RUNNING_PATH, SESSION_ACCOUNTS_PATH } from './state'
import { parseSubscriptionDate } from './subscription-date'

export interface DoctorCheckItem {
  id: 'node' | 'codex' | 'claude' | 'apis' | 'locks' | 'config'
  status: 'ok' | 'warn' | 'err'
  detail: string
  fixable?: boolean
}

export interface DoctorReport {
  checkedAt: number
  checks: DoctorCheckItem[]
  fixableCount: number
  fixedSummary?: string
}

const STALE_LOCK_MS = 5 * 60 * 1000
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000
const CONFIG_FILES = [
  'config.json',
  'ui-prefs.json',
  'accounts.json',
  'bee-api.json',
  'openai-api.json',
  'claude-api.json',
]

const exec = promisify(execFile)
const cliOptions = { cwd: homedir(), shell: process.platform === 'win32', timeout: 3000, windowsHide: true }

async function execVersion(tool: 'npm' | 'codex' | 'claude'): Promise<string | undefined> {
  try {
    const { stdout } = await exec(tool, ['--version'], cliOptions)
    // Only expose the numeric version, never arbitrary command output.
    return stdout.match(/\bv?(\d+\.\d+\.\d+)\b/i)?.[1] ?? 'OK'
  } catch {
    return undefined
  }
}

// The panel's full Claude probe also fetches quota. Doctor only needs sign-in and subscription dates.
async function readClaudeAccountInfo(configDir: string): Promise<ClaudeAccountInfo | undefined> {
  try {
    const env = configDir ? { ...process.env, CLAUDE_CONFIG_DIR: configDir } : process.env
    const { stdout } = await exec('claude', ['auth', 'status'], { ...cliOptions, env })
    if (JSON.parse(stdout)?.loggedIn !== true) return
  } catch { return }

  const dirs = configDir ? [configDir] : [join(homedir(), '.claude'), homedir()]
  for (const dir of dirs) {
    try {
      const account = JSON.parse(readFileSync(join(dir, '.claude.json'), 'utf8'))?.oauthAccount
      const trial = parseSubscriptionDate(account?.claudeCodeTrialEndsAt)
      if (trial && trial.getTime() > Date.now()) return { subscriptionUntil: trial.toISOString() }
      const renewal = parseSubscriptionDate(account?.subscriptionCreatedAt)
      if (!renewal) continue
      // Match the panel's monthly renewal estimate, including short months.
      const day = renewal.getUTCDate()
      while (renewal.getTime() <= Date.now()) {
        renewal.setUTCMonth(renewal.getUTCMonth() + 2, 0)
        renewal.setUTCDate(Math.min(day, renewal.getUTCDate()))
      }
      return { subscriptionUntil: renewal.toISOString(), subscriptionEstimated: true }
    } catch { /* Subscription metadata is optional. */ }
  }
  return {}
}

function accountCheck(
  id: 'codex' | 'claude', version: string | undefined, profiles: { id: string; label: string; info?: { subscriptionUntil?: string } }[],
  health: Record<string, AccountHealthError>, lang: Lang, liveIds: readonly string[] = [],
): DoctorCheckItem {
  const vi = lang === 'vi'
  const t = WEBVIEW_STRINGS[lang]
  const labels = { auth: t.healthAuthExpired, expired: t.healthPlanExpired, quota: t.healthQuotaExhausted, error: t.healthCliError }
  const now = Date.now()
  const issues: string[] = []
  let failed = false
  let signedIn = 0
  let soon = 0
  for (const profile of profiles) {
    if (profile.info) signedIn++
    const until = parseSubscriptionDate(profile.info?.subscriptionUntil)
    const issue = recentAccountHealth(health[`${id}:${profile.id}`])
    const past = until && until.getTime() <= now
    // A live account already renewed; its local subscription date is just stale.
    const expired = past && !liveIds.includes(profile.id)
    const kind = issue?.kind ?? (expired ? 'expired' : undefined)
    if (kind) {
      issues.push(`${profile.label} — ${labels[kind]}`)
      if (kind === 'auth' || kind === 'expired') failed = true
    }
    if (until && !past && until.getTime() <= now + THREE_DAYS_MS) soon++
  }
  const parts = [version ? `CLI ${version}` : (vi ? 'Không tìm thấy CLI' : 'CLI unavailable')]
  parts.push(vi ? `${signedIn} tài khoản đã đăng nhập` : `${signedIn} signed in`, ...issues)
  if (soon) parts.push(vi ? `${soon} hết hạn trong 3 ngày` : `${soon} expiring within 3 days`)
  const status = failed ? 'err' : issues.length || soon || !version || !signedIn ? 'warn' : 'ok'
  return { id, status, detail: parts.join(' · ') }
}

async function checkClaude(lang: Lang, health: Record<string, AccountHealthError>): Promise<DoctorCheckItem> {
  try {
    const { accounts } = readClaudeAccountsStore()
    const [version, info] = await Promise.all([
      execVersion('claude'), Promise.all(accounts.map(a => readClaudeAccountInfo(a.configDir))),
    ])
    return accountCheck('claude', version, accounts.map((a, i) => ({ ...a, info: info[i] })), health, lang)
  } catch {
    return { id: 'claude', status: 'err', detail: lang === 'vi' ? 'Không đọc được tài khoản Claude' : 'Cannot read Claude accounts' }
  }
}

function checkApis(vi: boolean): DoctorCheckItem {
  const apis = { Bee: readBeeApiConfig(), OpenAI: readProviderApiConfig('openai'), Claude: readProviderApiConfig('claude') }
  const count = Object.values(apis).filter(api => api.apiKey).length
  const parts = [vi ? `${count}/3 API đã có khóa` : `${count}/3 APIs with keys`]
  let missing = false
  for (const [name, api] of Object.entries(apis)) {
    if (api.mode === 'off') continue
    const mode = api.mode === 'fallback' ? (vi ? 'dự phòng' : 'fallback') : (vi ? 'ưu tiên' : 'priority')
    const noModels = !!api.apiKey && !api.models.length
    missing ||= noModels
    parts.push(`${name} ${mode}` + (noModels ? (vi ? ' (chưa có mô hình)' : ' (no models)') : ''))
  }
  return { id: 'apis', status: missing ? 'warn' : 'ok', detail: parts.join(' · ') }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function checkConfig(vi: boolean): DoctorCheckItem {
  const invalid = CONFIG_FILES.filter(name => {
    try {
      return !isObject(JSON.parse(readFileSync(join(DATA_DIR, name), 'utf8')))
    } catch (err) {
      return (err as NodeJS.ErrnoException).code !== 'ENOENT'
    }
  })
  return invalid.length
    ? { id: 'config', status: 'err', detail: (vi ? 'JSON không hợp lệ — ' : 'Invalid JSON — ') + invalid.join(', ') }
    : { id: 'config', status: 'ok', detail: vi ? 'Cấu hình hợp lệ' : 'Configuration valid' }
}

function deadPid(entry: unknown): boolean {
  const pid = isObject(entry) ? entry.pid : undefined
  if (typeof pid !== 'number' || !Number.isSafeInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return false
  } catch (err) {
    // Permission failures and unknown errors do not prove the process is gone.
    return (err as NodeJS.ErrnoException).code === 'ESRCH'
  }
}

function inspectState(fix: boolean) {
  const counts = { locks: 0, running: 0, inFlight: 0, cooldowns: 0, skipped: 0 }
  const cutoff = Date.now() - STALE_LOCK_MS
  let names: string[]
  try {
    names = readdirSync(DATA_DIR)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') counts.skipped++
    return counts
  }
  for (const name of names) {
    if (!name.endsWith('.lock')) continue
    const path = join(DATA_DIR, name)
    try {
      const stat = lstatSync(path, { throwIfNoEntry: false })
      if (!stat?.isFile() || stat.mtimeMs >= cutoff) continue
      // Locks are staging files, not owner records. Even a PID in the staged
      // JSON belongs to a task and cannot prove the writer has exited.
      if (!fix) counts.locks++
    } catch { counts.skipped++ }
  }

  for (const path of [RUNNING_PATH, SESSION_ACCOUNTS_PATH, join(DATA_DIR, 'claude-session-accounts.json')]) {
    const lock = path + '.lock'
    let acquired = false
    try {
      if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) continue
      // Use the delegate's exclusive staging file so a concurrent writer keeps its changes.
      if (fix) {
        writeFileSync(lock, '', { flag: 'wx', mode: 0o600 })
        acquired = true
      }
      const data = JSON.parse(readFileSync(path, 'utf8'))
      const running = path === RUNNING_PATH
      const tasks = Array.isArray(data) ? data : data?.tasks
      if (running ? !Array.isArray(tasks) : !isObject(data)) {
        counts.skipped++
        continue
      }
      const entries: unknown[] = running ? tasks : Array.isArray(data.inFlight) ? data.inFlight : []
      const kept = entries.filter(entry => !deadPid(entry))
      const dead = entries.length - kept.length
      let cooldowns = 0
      if (!running) {
        if (dead) data.inFlight = kept
        for (const key of ['cooldowns', 'cooldown']) {
          const value = data[key]
          if (!isObject(value) && !Array.isArray(value)) continue
          cooldowns += Object.keys(value).length
          data[key] = Array.isArray(value) ? [] : {}
        }
      }
      if (fix && (dead || cooldowns)) {
        if (running && !Array.isArray(data)) data.tasks = kept
        writeFileSync(lock, JSON.stringify(Array.isArray(data) ? kept : data) + '\n', 'utf8')
        renameSync(lock, path)
        acquired = false
      }
      counts[running ? 'running' : 'inFlight'] += dead
      counts.cooldowns += cooldowns
    } catch {
      counts.skipped++
    } finally {
      if (acquired) {
        try { unlinkSync(lock) } catch { counts.skipped++ }
      }
    }
  }
  return counts
}

function stateSummary(counts: ReturnType<typeof inspectState>, vi: boolean) {
  const { locks, running, inFlight, cooldowns, skipped } = counts
  const parts = []
  if (locks) parts.push(vi ? `${locks} khóa cũ (giữ lại)` : `old locks preserved ${locks}`)
  if (running) parts.push(vi ? `${running} PID đã dừng (running)` : `dead running PIDs ${running}`)
  if (inFlight) parts.push(vi ? `${inFlight} PID đã dừng (inFlight)` : `dead inFlight PIDs ${inFlight}`)
  if (cooldowns) parts.push(vi ? `${cooldowns} mục chờ` : `cooldowns ${cooldowns}`)
  const fixable = running + inFlight + cooldowns > 0
  if (skipped) parts.push(vi ? `bỏ qua ${skipped}` : `skipped ${skipped}`)
  return { fixable, detail: parts.join(', ') }
}

export async function runDoctorChecks(lang: Lang = 'en', liveCodexIds: readonly string[] = []): Promise<DoctorReport> {
  const vi = lang === 'vi'
  const health = readAccountHealthMap()
  const [npm, codex, claude] = await Promise.all([execVersion('npm'), execVersion('codex'), checkClaude(lang, health)])
  const accounts = readCodexAccountsStore().accounts.map(a => {
    const info = readCodexAccount(a.codexHome)
    const signedIn = info.email || info.plan || info.accountId || info.authMode || info.subscriptionUntil
    return { ...a, info: signedIn ? info : undefined }
  })
  const state = stateSummary(inspectState(false), vi)
  const checks: DoctorCheckItem[] = [
    {
      id: 'node', status: npm ? 'ok' : 'warn',
      detail: `Node ${process.version} · ${npm ? `npm ${npm}` : vi ? 'Không tìm thấy npm' : 'npm unavailable'}`,
    },
    accountCheck('codex', codex, accounts, health, lang, liveCodexIds),
    claude,
    checkApis(vi),
    {
      id: 'locks', status: state.detail ? 'warn' : 'ok', fixable: state.fixable,
      detail: state.detail || (vi ? 'Không cần dọn dẹp' : 'No cleanup needed'),
    },
    checkConfig(vi),
  ]
  return { checkedAt: Date.now(), checks, fixableCount: checks.filter(item => item.fixable).length }
}

export async function runDoctorAutoFix(lang: Lang = 'en', liveCodexIds: readonly string[] = []): Promise<DoctorReport> {
  const vi = lang === 'vi'
  const { fixable, detail } = stateSummary(inspectState(true), vi)
  const report = await runDoctorChecks(lang, liveCodexIds)
  report.fixedSummary = fixable ? (vi ? 'Đã dọn — ' : 'Cleaned — ') + detail
    : detail || (vi ? 'Không cần dọn dẹp' : 'No cleanup needed')
  return report
}
