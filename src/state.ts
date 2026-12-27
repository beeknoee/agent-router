import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { closeSync, mkdirSync, openSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, relative } from 'node:path'
import { HOST_STRINGS, Lang } from './i18n'

export type OffState = 'enabled' | 'disabled' | 'auto'
export type AccountStrategy = 'smart' | 'sticky'

export interface CodexWin {
  used: number
  minutes: number
  resetsAt: number
}

export interface CodexResetCredits {
  availableCount: number
  nextExpiresAt?: number
  expiresAtList?: number[]
}

export interface CodexLimits {
  at: number
  plan: string
  p?: CodexWin
  s?: CodexWin
  resetCredits?: CodexResetCredits
}

export interface RecentSession {
  conversationId: string
  title?: string
  workspacePaths: string[]
  updatedAt: number
}

export interface RunningTask {
  id: string
  pid?: number
  session: string
  tier: string
  model: string
  task: string
  account?: string
  startedAt: number
}

export interface RouterConfig {
  easy_model?: string
  easy_effort?: string
  medium_model?: string
  medium_effort?: string
  hard_model?: string
  hard_effort?: string
  reserve_percent: number
  account_strategy?: AccountStrategy
}

export interface UiPrefs {
  lang?: string
  minimalMode?: boolean
  cardOrder?: string[]
  orderUpdatedAt?: number
  codexCompact?: boolean
  codexCompactMap?: Record<string, boolean>
  agyCompact?: boolean
  claudeCompact?: boolean
  tokenScope?: 'session' | 'account' | 'all' | 'history'
}

export interface CodexProfileConfig {
  id: string
  label: string
  codexHome: string
  locked?: boolean
  lastEmail?: string
}

export interface CodexAccountsStore {
  activeId: string
  accounts: CodexProfileConfig[]
  /** When the user last dragged the accounts. Older session pins are ignored. */
  orderUpdatedAt?: number
}

export const DATA_DIR = join(homedir(), '.gemini', 'codex-router')
export const LEDGER_PATH = join(DATA_DIR, 'ledger.jsonl')
export const OFF_PATH = join(DATA_DIR, 'codex-off.txt')
export const GUARD_PATH = join(DATA_DIR, 'codex-guard.txt')
export const PRIORITY_DEFAULT_PATH = join(DATA_DIR, 'codex-priority-default.txt')
export const WRITE_DEFAULT_PATH = join(DATA_DIR, 'write-mode-default.txt')
export const CONFIG_PATH = join(DATA_DIR, 'config.json')
const UI_PREFS_PATH = join(DATA_DIR, 'ui-prefs.json')
export const ACCOUNTS_PATH = join(DATA_DIR, 'accounts.json')
export const SESSION_ACCOUNTS_PATH = join(DATA_DIR, 'session-accounts.json')
export const PROFILES_DIR = join(DATA_DIR, 'profiles')
export const ACTIVE_SESSION_PATH = join(DATA_DIR, 'active-session.json')
export const RECENT_SESSIONS_PATH = join(DATA_DIR, 'recent-sessions.json')
export const RUNNING_PATH = join(DATA_DIR, 'running.json')

const DEFAULT_ACCOUNT: CodexProfileConfig = { id: 'default', label: 'TK 1', codexHome: '' }
const MAX_ACCOUNTS = 10
const SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000

const SAFE_ID = /^[\w-]+$/

function ensureWrite(filePath: string, content: string): boolean {
  try {
    mkdirSync(dirname(filePath), { recursive: true })
    writeFileSync(filePath, content, 'utf8')
    return true
  } catch {
    return false
  }
}

function writeJsonAtomic(filePath: string, value: object): boolean {
  const temp = `${filePath}.${randomUUID()}.tmp`
  let renamed = false
  try {
    mkdirSync(dirname(filePath), { recursive: true })
    const content = JSON.stringify(value, null, 2) + '\n'
    writeFileSync(temp, content, 'utf8')
    try {
      renameSync(temp, filePath)
      renamed = true
    } catch {
      if (process.platform !== 'win32') return false
      writeFileSync(filePath, content, 'utf8')
    }
    return true
  } catch {
    return false
  } finally {
    if (!renamed) {
      try { rmSync(temp, { force: true }) } catch {}
    }
  }
}

function readTrimmed(filePath: string): string | null {
  try {
    return readFileSync(filePath, 'utf8').trim()
  } catch {
    return null
  }
}

export function isValidSessionId(id: string | undefined): id is string {
  return typeof id === 'string' && SAFE_ID.test(id)
}

export function leftPct(w: CodexWin, now = Date.now()): number {
  if (w.resetsAt && w.resetsAt <= now) return 100
  return Math.max(0, Math.min(100, Math.round(100 - w.used)))
}

export function pausedLeft(l: CodexLimits, reserve: number, now = Date.now()): number | null {
  if (reserve <= 0 || !l.p) return null
  if (l.p.resetsAt && l.p.resetsAt <= now) return null
  const left = leftPct(l.p, now)
  return left <= reserve ? left : null
}

export function readOffState(): OffState {
  const v = readTrimmed(OFF_PATH)
  return v === 'disabled' || v === 'auto' ? v : 'enabled'
}

export function writeOffState(v: OffState): boolean {
  return ensureWrite(OFF_PATH, v)
}

export function readGuardOn(): boolean {
  return readTrimmed(GUARD_PATH) !== 'off'
}

export function writeGuardOn(on: boolean): boolean {
  return ensureWrite(GUARD_PATH, on ? 'on' : 'off')
}

export function readWriteDefault(): boolean {
  return readTrimmed(WRITE_DEFAULT_PATH) === 'on'
}

export function writeWriteDefault(on: boolean): boolean {
  return ensureWrite(WRITE_DEFAULT_PATH, on ? 'on' : 'off')
}

export function readPriorityDefault(): boolean {
  return readTrimmed(PRIORITY_DEFAULT_PATH) === 'on'
}

export function writePriorityDefault(on: boolean): boolean {
  return ensureWrite(PRIORITY_DEFAULT_PATH, on ? 'on' : 'off')
}

export function readWriteOverride(sessionId: string | undefined): boolean | null {
  if (!isValidSessionId(sessionId)) return null
  const v = readTrimmed(join(DATA_DIR, 'write-mode', `${sessionId}.txt`))
  return v === null ? null : v === 'on'
}

export function readWriteMode(sessionId: string | undefined): boolean {
  const ov = readWriteOverride(sessionId)
  return ov !== null ? ov : readWriteDefault()
}

export function writeWriteMode(sessionId: string, on: boolean): boolean {
  if (!isValidSessionId(sessionId)) return false
  return ensureWrite(join(DATA_DIR, 'write-mode', `${sessionId}.txt`), on ? 'on' : 'off')
}

export function readPriorityOverride(sessionId: string | undefined): boolean | null {
  if (!isValidSessionId(sessionId)) return null
  const v = readTrimmed(join(DATA_DIR, 'codex-priority', `${sessionId}.txt`))
  return v === null ? null : v === 'on'
}

export function readPriorityMode(sessionId: string | undefined): boolean {
  const ov = readPriorityOverride(sessionId)
  return ov !== null ? ov : readPriorityDefault()
}

export function writePriorityMode(sessionId: string, on: boolean): boolean {
  if (!isValidSessionId(sessionId)) return false
  return ensureWrite(join(DATA_DIR, 'codex-priority', `${sessionId}.txt`), on ? 'on' : 'off')
}

/** The account to use when the active one is gone: first unlocked, else first, else none. */
export function fallbackActiveId(accounts: { id: string; locked?: boolean }[]): string {
  return (accounts.find((a) => !a.locked) ?? accounts[0])?.id ?? ''
}

export function readCodexAccountsStore(): CodexAccountsStore {
  let parsed: Partial<CodexAccountsStore> | null = null
  try {
    parsed = JSON.parse(readFileSync(ACCOUNTS_PATH, 'utf8')) as Partial<CodexAccountsStore> | null
  } catch {
    // default single account
  }
  // Only a missing list implies the default account. A saved list is used as is, even when empty.
  if (!parsed || !Array.isArray(parsed.accounts)) {
    return { activeId: DEFAULT_ACCOUNT.id, accounts: [{ ...DEFAULT_ACCOUNT, label: '#1' }] }
  }
  const accounts: CodexProfileConfig[] = []
  const seen = new Set<string>()
  for (const item of parsed.accounts) {
    if (!item || typeof item !== 'object') continue
    const id = typeof item.id === 'string' ? item.id.trim() : ''
    if (!id || !SAFE_ID.test(id) || seen.has(id)) continue
    seen.add(id)
    const lastEmail = typeof item.lastEmail === 'string' && item.lastEmail.trim() ? item.lastEmail.trim() : undefined
    const customHome = typeof item.codexHome === 'string' ? item.codexHome.trim() : ''
    const codexHome = id === DEFAULT_ACCOUNT.id ? '' : customHome || join(PROFILES_DIR, id)
    accounts.push({
      id, label: `#${accounts.length + 1}`, codexHome,
      ...(item.locked === true ? { locked: true } : {}), ...(lastEmail ? { lastEmail } : {}),
    })
  }
  const activeId = typeof parsed.activeId === 'string' && seen.has(parsed.activeId) ? parsed.activeId : fallbackActiveId(accounts)
  const orderUpdatedAt = Number.isFinite(parsed.orderUpdatedAt) ? parsed.orderUpdatedAt : undefined
  return { activeId, accounts, ...(orderUpdatedAt ? { orderUpdatedAt } : {}) }
}

export function saveCodexAccountsStore(store: CodexAccountsStore): boolean {
  const temp = `${ACCOUNTS_PATH}.${randomUUID()}.tmp`
  try {
    mkdirSync(DATA_DIR, { recursive: true })
    writeFileSync(temp, JSON.stringify(store, null, 2) + '\n', 'utf8')
    renameSync(temp, ACCOUNTS_PATH)
    return true
  } catch {
    try { rmSync(temp, { force: true }) } catch {}
    return false
  }
}

export function rememberCodexAccountEmail(id: string, email?: string): void {
  const clean = typeof email === 'string' ? email.trim() : ''
  if (!clean) return
  const store = readCodexAccountsStore()
  const target = store.accounts.find((a) => a.id === id)
  if (!target || target.lastEmail === clean) return
  target.lastEmail = clean
  saveCodexAccountsStore(store)
}

export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

export function accountsInOrder<T extends { id: string }>(accounts: T[], order: string[]): T[] {
  const remaining = new Map(accounts.map(account => [account.id, account]))
  const ordered: T[] = []
  for (const id of order) {
    const account = remaining.get(id)
    if (account) {
      ordered.push(account)
      remaining.delete(id)
    }
  }
  return [...ordered, ...remaining.values()]
}

export function reorderCodexAccounts(order: string[]): { ok: boolean; store: CodexAccountsStore } {
  const store = readCodexAccountsStore()
  store.accounts = accountsInOrder(store.accounts, order)
  store.accounts.forEach((account, i) => { account.label = `#${i + 1}` })
  store.orderUpdatedAt = Date.now()
  return { ok: saveCodexAccountsStore(store), store }
}

export function addCodexAccount(): { ok: boolean; account?: CodexProfileConfig; store: CodexAccountsStore } {
  const store = readCodexAccountsStore()
  if (store.accounts.length >= MAX_ACCOUNTS) {
    return { ok: false, store }
  }
  // Never reuse a removed account's id: its cooldowns, session pins and token history are keyed by it.
  const id = `acc-${randomUUID().slice(0, 8)}`
  const codexHome = join(PROFILES_DIR, id)
  try {
    mkdirSync(codexHome, { recursive: true })
  } catch {
    return { ok: false, store }
  }
  const account: CodexProfileConfig = { id, label: `#${store.accounts.length + 1}`, codexHome }
  store.accounts.push(account)
  if (!store.activeId) store.activeId = id
  const ok = saveCodexAccountsStore(store)
  return { ok, account: ok ? account : undefined, store }
}

/** True only for folders inside profiles/, so removing an account can never delete ~/.codex. */
function isIsolatedProfile(codexHome: string): boolean {
  if (!codexHome) return false
  const path = relative(PROFILES_DIR, codexHome)
  return path !== '' && !path.startsWith('..') && !isAbsolute(path)
}

export function removeCodexAccount(id: string): { ok: boolean; store: CodexAccountsStore } {
  const store = readCodexAccountsStore()
  const target = store.accounts.find((a) => a.id === id)
  if (!target) return { ok: false, store }
  store.accounts = store.accounts
    .filter((a) => a.id !== id)
    .map((a, idx) => ({ ...a, label: `#${idx + 1}` }))
  if (store.activeId === id) {
    store.activeId = fallbackActiveId(store.accounts)
  }
  const ok = saveCodexAccountsStore(store)
  if (ok && isIsolatedProfile(target.codexHome)) {
    try {
      rmSync(target.codexHome, { recursive: true, force: true })
    } catch {
      // ignore cleanup error
    }
  }
  return { ok, store }
}

export function setActiveCodexAccount(id: string): { ok: boolean; reason?: 'locked' | 'missing'; store: CodexAccountsStore } {
  const store = readCodexAccountsStore()
  const target = store.accounts.find((a) => a.id === id)
  if (!target) return { ok: false, reason: 'missing', store }
  if (target.locked) return { ok: false, reason: 'locked', store }
  store.activeId = id
  const ok = saveCodexAccountsStore(store)
  return { ok, store }
}

export function toggleCodexAccountLock(id: string): { ok: boolean; locked: boolean; label: string; store: CodexAccountsStore } {
  const store = readCodexAccountsStore()
  const target = store.accounts.find((a) => a.id === id)
  if (!target) return { ok: false, locked: false, label: id, store }
  const nextLocked = !target.locked
  target.locked = nextLocked || undefined
  if (nextLocked && store.activeId === id) {
    const fallback = store.accounts.find((a) => !a.locked)
    if (fallback) store.activeId = fallback.id
  } else if (!nextLocked) {
    const curActive = store.accounts.find((a) => a.id === store.activeId)
    if (!curActive || curActive.locked) store.activeId = id
  }
  const ok = saveCodexAccountsStore(store)
  return { ok, locked: nextLocked, label: target.label, store }
}

export function applyGuardMulti(limitsList: CodexLimits[], reserve: number): OffState {
  const st = readOffState()
  if (limitsList.length === 0) {
    // No Codex account is left to protect, so release an earlier automatic pause.
    if (st !== 'auto') return st
    writeOffState('enabled')
    return 'enabled'
  }
  const guardOn = readGuardOn()
  const withData = limitsList.filter((l) => l && l.at > 0 && l.p)
  if (withData.length === 0) {
    if (st === 'auto' && !guardOn) {
      writeOffState('enabled')
      return 'enabled'
    }
    return st
  }
  const allPaused = withData.every((l) => pausedLeft(l, reserve) !== null)
  if (guardOn && allPaused && st === 'enabled') {
    writeOffState('auto')
    return 'auto'
  }
  if (st === 'auto' && (!guardOn || !allPaused)) {
    writeOffState('enabled')
    return 'enabled'
  }
  return st
}

export function applyGuard(limits: CodexLimits, reserve: number): OffState {
  return applyGuardMulti([limits], reserve)
}

export function toggleOff(limits: CodexLimits, reserve: number, lang: Lang = 'en'): { ok: boolean; state: OffState; message: string } {
  const t = HOST_STRINGS[lang]
  const st = readOffState()
  if (st === 'enabled') {
    const ok = writeOffState('disabled')
    return {
      ok,
      state: ok ? 'disabled' : st,
      message: ok ? t.stateOffDone : t.stateOffFail,
    }
  }
  if (readGuardOn() && pausedLeft(limits, reserve) !== null) {
    return {
      ok: false,
      state: st,
      message: t.stateOffBlocked(reserve),
    }
  }
  const ok = writeOffState('enabled')
  return {
    ok,
    state: ok ? 'enabled' : st,
    message: ok ? t.stateOnDone : t.stateOnFail,
  }
}

export function toggleGuard(limits: CodexLimits, reserve: number, lang: Lang = 'en'): { ok: boolean; guardOn: boolean; offState: OffState; message: string } {
  const t = HOST_STRINGS[lang]
  const next = !readGuardOn()
  const ok = writeGuardOn(next)
  if (!ok) {
    return {
      ok: false,
      guardOn: !next,
      offState: readOffState(),
      message: t.guardFail,
    }
  }
  const st = applyGuard(limits, reserve)
  return {
    ok: true,
    guardOn: next,
    offState: st,
    message: next ? t.guardOn(reserve) : t.guardOff,
  }
}

export function toggleWrite(sessionId: string, lang: Lang = 'en'): { ok: boolean; writeOn: boolean; message: string } {
  const t = HOST_STRINGS[lang]
  if (!isValidSessionId(sessionId)) {
    return { ok: false, writeOn: false, message: t.noticeInvalidSession }
  }
  const next = !readWriteMode(sessionId)
  const ok = writeWriteMode(sessionId, next)
  if (!ok) {
    return { ok: false, writeOn: !next, message: t.writeFail }
  }
  return {
    ok: true,
    writeOn: next,
    message: next ? t.writeOn : t.writeOff,
  }
}

export function togglePriority(sessionId: string, lang: Lang = 'en'): { ok: boolean; priorityOn: boolean; message: string } {
  const t = HOST_STRINGS[lang]
  if (!isValidSessionId(sessionId)) {
    return { ok: false, priorityOn: false, message: t.noticeInvalidSession }
  }
  const next = !readPriorityMode(sessionId)
  const ok = writePriorityMode(sessionId, next)
  if (!ok) {
    return { ok: false, priorityOn: !next, message: t.priorityFail }
  }
  return {
    ok: true,
    priorityOn: next,
    message: next ? t.priorityOn : t.priorityOff,
  }
}

export function togglePriorityDefault(lang: Lang = 'en'): { ok: boolean; defaultOn: boolean; message: string } {
  const t = HOST_STRINGS[lang]
  const next = !readPriorityDefault()
  const ok = writePriorityDefault(next)
  if (!ok) {
    return { ok: false, defaultOn: !next, message: t.priorityDefaultFail }
  }
  return {
    ok: true,
    defaultOn: next,
    message: next ? t.priorityDefaultOn : t.priorityDefaultOff,
  }
}

export function toggleWriteDefault(lang: Lang = 'en'): { ok: boolean; defaultOn: boolean; message: string } {
  const t = HOST_STRINGS[lang]
  const next = !readWriteDefault()
  const ok = writeWriteDefault(next)
  if (!ok) {
    return { ok: false, defaultOn: !next, message: t.writeDefaultFail }
  }
  return {
    ok: true,
    defaultOn: next,
    message: next ? t.writeDefaultOn : t.writeDefaultOff,
  }
}

export function saveRouterConfig(cfg: Partial<RouterConfig>): boolean {
  return writeJsonAtomic(CONFIG_PATH, cfg)
}

const INTERNAL_SYSTEM_PREFIX = /^The following is a <SYSTEM_MESSAGE>\b/i

function inspectConversation(id: string): { title: string; isInternal: boolean } {
  if (!isValidSessionId(id)) return { title: '', isInternal: false }
  const geminiRoot = join(homedir(), '.gemini')
  const roots = [join(geminiRoot, 'antigravity-ide'), join(geminiRoot, 'antigravity')]

  // 1. Read user/agent title from annotations/<id>.pbtxt
  for (const r of roots) {
    try {
      const pbtxt = readFileSync(join(r, 'annotations', `${id}.pbtxt`), 'utf8')
      const m = pbtxt.match(/title:\s*"((?:\\.|[^"\\])*)"/)
      if (m && m[1]) {
        const unescaped = m[1].replace(/\\(["\\])/g, '$1').trim()
        if (INTERNAL_SYSTEM_PREFIX.test(unescaped)) {
          return { title: '', isInternal: true }
        }
        if (unescaped) return { title: unescaped, isInternal: false }
      }
    } catch {
      // ignore
    }
  }

  // 2. Fallback: first line of first user message in transcript.jsonl
  for (const r of roots) {
    let fd: number | undefined
    try {
      const p = join(r, 'brain', id, '.system_generated', 'logs', 'transcript.jsonl')
      fd = openSync(p, 'r')
      const buf = Buffer.alloc(4096)
      const bytes = readSync(fd, buf, 0, buf.length, 0)
      if (bytes <= 0) continue
      const firstLine = buf.subarray(0, bytes).toString('utf8').split('\n')[0] || ''
      if (!firstLine.startsWith('{')) continue
      if (
        firstLine.includes('"type":"SYSTEM_MESSAGE"') ||
        firstLine.includes('"source":"SYSTEM"') ||
        firstLine.includes('The following is a <SYSTEM_MESSAGE>')
      ) {
        return { title: '', isInternal: true }
      }
      const parsed = JSON.parse(firstLine)
      if (parsed?.source === 'SYSTEM' || parsed?.type === 'SYSTEM_MESSAGE') {
        return { title: '', isInternal: true }
      }
      const content = typeof parsed?.content === 'string' ? parsed.content : ''
      const reqMatch = content.match(/<USER_REQUEST>([\s\S]*?)(?:<\/USER_REQUEST>|$)/)
      if (!reqMatch && INTERNAL_SYSTEM_PREFIX.test(content.trim())) {
        return { title: '', isInternal: true }
      }
      const body = (reqMatch ? reqMatch[1] : content).trim()
      const firstNonEmpty = body
        .split(/\r?\n/)
        .map((l: string) => l.replace(/^#+\s*/, '').trim())
        .find((l: string) => l.length > 0)
      if (firstNonEmpty) {
        if (INTERNAL_SYSTEM_PREFIX.test(firstNonEmpty)) {
          return { title: '', isInternal: true }
        }
        return {
          title: firstNonEmpty.length > 50 ? firstNonEmpty.slice(0, 49) + '…' : firstNonEmpty,
          isInternal: false,
        }
      }
    } catch {
      // ignore
    } finally {
      if (fd !== undefined) {
        try { closeSync(fd) } catch {}
      }
    }
  }

  return { title: '', isInternal: false }
}

export function readRecentSessions(): RecentSession[] {
  const result: RecentSession[] = []
  const seen = new Set<string>()

  const pushIfValid = (item: unknown) => {
    if (!item || typeof item !== 'object') return
    const obj = item as Record<string, unknown>
    const id = typeof obj.conversationId === 'string' ? obj.conversationId : ''
    if (!isValidSessionId(id) || seen.has(id)) return
    seen.add(id)
    const info = inspectConversation(id)
    if (info.isInternal) return
    result.push({
      conversationId: id,
      title: info.title || undefined,
      workspacePaths: Array.isArray(obj.workspacePaths)
        ? obj.workspacePaths.filter((p): p is string => typeof p === 'string')
        : [],
      updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : 0,
    })
  }

  try {
    pushIfValid(JSON.parse(readFileSync(ACTIVE_SESSION_PATH, 'utf8')))
  } catch {
    // ignore
  }
  const rest: RecentSession[] = []
  try {
    const arr = JSON.parse(readFileSync(RECENT_SESSIONS_PATH, 'utf8'))
    if (Array.isArray(arr)) {
      for (const item of arr) {
        const before = result.length
        pushIfValid(item)
        if (result.length > before) {
          rest.push(result.pop()!)
        }
      }
    }
  } catch {
    // ignore
  }

  rest.sort((a, b) => b.updatedAt - a.updatedAt)
  return [...result, ...rest]
}

const STALE_RUNNING_MS = 15 * 60 * 1000

function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return Boolean(err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'EPERM')
  }
}

export function readRunningTasks(): RunningTask[] {
  try {
    const arr = JSON.parse(readFileSync(RUNNING_PATH, 'utf8'))
    if (!Array.isArray(arr)) return []
    const now = Date.now()
    // Snapshot reads must not overwrite concurrent registrations or cancellations.
    return arr.filter(
      (item): item is RunningTask => {
        if (!item || typeof item.id !== 'string' || typeof item.startedAt !== 'number') return false
        if (typeof item.pid === 'number' && Number.isInteger(item.pid) && item.pid > 0) return isPidAlive(item.pid)
        return now - item.startedAt < STALE_RUNNING_MS
      },
    )
  } catch {
    return []
  }
}

export function cancelRunningTaskById(runId: string): { ok: boolean; killed: boolean } {
  if (!runId) return { ok: false, killed: false }
  const list = readRunningTasks()
  const target = list.find((t) => t.id === runId)
  if (!target) return { ok: false, killed: false }
  let killed = false
  if (typeof target.pid === 'number' && Number.isInteger(target.pid) && target.pid > 0) {
    try {
      if (process.platform === 'win32') {
        execFile('taskkill', ['/PID', String(target.pid), '/T', '/F'], { windowsHide: true }, () => {})
      } else {
        process.kill(target.pid, 'SIGTERM')
      }
      killed = true
    } catch {
      // process may already have exited
    }
  }
  const next = list.filter((t) => t.id !== runId)
  try {
    mkdirSync(DATA_DIR, { recursive: true })
    writeFileSync(RUNNING_PATH, JSON.stringify(next), 'utf8')
  } catch {
    // non-fatal
  }
  return { ok: true, killed }
}

function readJsonObject(path: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8'))
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
  } catch {}
  return {}
}

export function isTokenScope(value: unknown): value is NonNullable<UiPrefs['tokenScope']> {
  return value === 'session' || value === 'account' || value === 'all' || value === 'history'
}

export function readUiPrefs(): UiPrefs {
  const raw = readJsonObject(UI_PREFS_PATH)
  const prefs: UiPrefs = {}
  if (typeof raw.lang === 'string') prefs.lang = raw.lang
  if (isStringArray(raw.cardOrder)) prefs.cardOrder = raw.cardOrder
  if (isTokenScope(raw.tokenScope)) prefs.tokenScope = raw.tokenScope
  for (const key of ['minimalMode', 'codexCompact', 'agyCompact', 'claudeCompact'] as const) {
    if (typeof raw[key] === 'boolean') prefs[key] = raw[key]
  }
  const map = raw.codexCompactMap
  if (map && typeof map === 'object' && !Array.isArray(map)) {
    prefs.codexCompactMap = Object.fromEntries(Object.entries(map).filter(([, v]) => typeof v === 'boolean'))
  }
  return prefs
}

export function writeUiPrefs(patch: UiPrefs): boolean {
  return writeJsonAtomic(UI_PREFS_PATH, { ...readJsonObject(UI_PREFS_PATH), ...patch })
}

export function clampReservePercent(pct: unknown): number {
  return typeof pct === 'number' && Number.isFinite(pct) ? Math.max(0, Math.min(100, Math.round(pct))) : 30
}

export function readReservePercentConfig(): number {
  return clampReservePercent(readJsonObject(CONFIG_PATH).reserve_percent)
}

export { readReservePercentConfig as readReservePercent }

export function setReservePercentConfig(pct: number): number {
  const clamped = clampReservePercent(pct)
  saveRouterConfig({ ...readJsonObject(CONFIG_PATH), reserve_percent: clamped })
  return clamped
}

export function readAccountStrategy(): AccountStrategy {
  return readJsonObject(CONFIG_PATH).account_strategy === 'sticky' ? 'sticky' : 'smart'
}

export function toggleAccountStrategy(lang: Lang): { strategy: AccountStrategy; message: string } {
  const cfg = readJsonObject(CONFIG_PATH)
  const current = cfg.account_strategy === 'sticky' ? 'sticky' : 'smart'
  const strategy = current === 'smart' ? 'sticky' : 'smart'
  const ok = saveRouterConfig({ ...cfg, account_strategy: strategy })
  const notices = {
    en: ['Smart account routing enabled.', 'Using the active account first.', 'Could not save the account strategy.'],
    vi: ['Đã bật định tuyến tài khoản thông minh.', 'Đã ưu tiên tài khoản đang hoạt động.', 'Không thể lưu chiến lược chọn tài khoản.'],
    zh: ['已启用智能账户路由。', '已优先使用当前账户。', '无法保存账户路由策略。'],
    es: ['Selección inteligente de cuentas activada.', 'Se dará prioridad a la cuenta activa.', 'No se pudo guardar la estrategia de selección de cuentas.'],
    fr: ['Le routage intelligent des comptes est activé.', 'Le compte actif sera utilisé en priorité.', 'Impossible d’enregistrer la stratégie de sélection des comptes.'],
  }[lang]
  if (!ok) return { strategy: current, message: notices[2] }
  return { strategy, message: notices[strategy === 'smart' ? 0 : 1] }
}

interface SessionAccounts {
  sessions: Record<string, { accountId: string; updatedAt: number }>
  cooldowns: Record<string, number>
  inFlight?: Array<{ pid: number; accountId: string; session: string; startedAt: number }>
}

function readSessionAccounts(): SessionAccounts {
  try {
    const stored = JSON.parse(readFileSync(SESSION_ACCOUNTS_PATH, 'utf8'))
    return { sessions: stored.sessions || {}, cooldowns: stored.cooldowns || {}, inFlight: stored.inFlight }
  } catch {}
  return { sessions: {}, cooldowns: {} }
}

export function readSessionAccountId(sessionId: string): string {
  const pin = readSessionAccounts().sessions[sessionId]
  return typeof pin?.accountId === 'string' && pin.updatedAt > Date.now() - SESSION_MAX_AGE ? pin.accountId : ''
}

export function pinSessionAccount(sessionId: string, accountId: string): void {
  if (!sessionId || !accountId) return
  // Both writers acquire the same exclusive staging file and publish it by rename.
  const lock = SESSION_ACCOUNTS_PATH + '.lock'
  try {
    mkdirSync(DATA_DIR, { recursive: true })
    const deadline = Date.now() + 2000
    for (;;) {
      try {
        writeFileSync(lock, '', { flag: 'wx' })
        break
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'EEXIST' || Date.now() >= deadline) return
        if (Date.now() - (statSync(lock, { throwIfNoEntry: false })?.mtimeMs ?? Date.now()) > 60000) {
          rmSync(lock, { force: true })
        }
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
      }
    }
    try {
      const store = readSessionAccounts()
      const now = Date.now()
      const recent = Object.entries(store.sessions)
        .filter(([id, pin]) => id !== sessionId && pin?.updatedAt > now - SESSION_MAX_AGE)
        .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      store.sessions = { [sessionId]: { accountId, updatedAt: now }, ...Object.fromEntries(recent.slice(0, 49)) }
      writeFileSync(lock, JSON.stringify(store) + '\n', 'utf8')
      renameSync(lock, SESSION_ACCOUNTS_PATH)
    } catch (err) {
      rmSync(lock, { force: true })
      throw err
    }
  } catch {
    // Pinning is best effort.
  }
}
