import { closeSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export type OffState = 'enabled' | 'disabled' | 'auto'

export interface CodexWin {
  used: number
  minutes: number
  resetsAt: number
}

export interface CodexLimits {
  at: number
  plan: string
  p?: CodexWin
  s?: CodexWin
}

export interface RecentSession {
  conversationId: string
  title?: string
  workspacePaths: string[]
  updatedAt: number
}

export interface RunningTask {
  id: string
  session: string
  tier: string
  model: string
  task: string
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
}

export const DATA_DIR = join(homedir(), '.gemini', 'codex-router')
export const LEDGER_PATH = join(DATA_DIR, 'ledger.jsonl')
export const OFF_PATH = join(DATA_DIR, 'codex-off.txt')
export const GUARD_PATH = join(DATA_DIR, 'codex-guard.txt')
export const CONFIG_PATH = join(DATA_DIR, 'config.json')
export const ACTIVE_SESSION_PATH = join(DATA_DIR, 'active-session.json')
export const RECENT_SESSIONS_PATH = join(DATA_DIR, 'recent-sessions.json')
export const RUNNING_PATH = join(DATA_DIR, 'running.json')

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

export function readWriteMode(sessionId: string | undefined): boolean {
  if (!isValidSessionId(sessionId)) return false
  return readTrimmed(join(DATA_DIR, 'write-mode', `${sessionId}.txt`)) === 'on'
}

export function writeWriteMode(sessionId: string, on: boolean): boolean {
  if (!isValidSessionId(sessionId)) return false
  return ensureWrite(join(DATA_DIR, 'write-mode', `${sessionId}.txt`), on ? 'on' : 'off')
}

export function readPriorityMode(sessionId: string | undefined): boolean {
  if (!isValidSessionId(sessionId)) return false
  return readTrimmed(join(DATA_DIR, 'codex-priority', `${sessionId}.txt`)) === 'on'
}

export function writePriorityMode(sessionId: string, on: boolean): boolean {
  if (!isValidSessionId(sessionId)) return false
  return ensureWrite(join(DATA_DIR, 'codex-priority', `${sessionId}.txt`), on ? 'on' : 'off')
}

export function applyGuard(limits: CodexLimits, reserve: number): OffState {
  const st = readOffState()
  const guardOn = readGuardOn()
  const left = pausedLeft(limits, reserve)
  if (guardOn && left !== null && st === 'enabled') {
    writeOffState('auto')
    return 'auto'
  }
  if (st === 'auto' && (!guardOn || (limits.at > 0 && left === null))) {
    writeOffState('enabled')
    return 'enabled'
  }
  return st
}

export function toggleOff(limits: CodexLimits, reserve: number): { ok: boolean; state: OffState; message: string } {
  const st = readOffState()
  if (st === 'enabled') {
    const ok = writeOffState('disabled')
    return {
      ok,
      state: ok ? 'disabled' : st,
      message: ok ? 'Đã tắt giao việc cho Codex (mọi hội thoại).' : 'Không ghi được công tắc tắt Codex.',
    }
  }
  if (readGuardOn() && pausedLeft(limits, reserve) !== null) {
    return {
      ok: false,
      state: st,
      message: `Hạn mức 5 giờ còn ≤ ${reserve}%. Tắt công tắc "Tự tắt ≤${reserve}%" nếu vẫn muốn dùng Codex.`,
    }
  }
  const ok = writeOffState('enabled')
  return {
    ok,
    state: ok ? 'enabled' : st,
    message: ok ? 'Đã bật lại giao việc cho Codex.' : 'Không ghi được công tắc bật Codex.',
  }
}

export function toggleGuard(limits: CodexLimits, reserve: number): { ok: boolean; guardOn: boolean; offState: OffState; message: string } {
  const next = !readGuardOn()
  const ok = writeGuardOn(next)
  if (!ok) {
    return {
      ok: false,
      guardOn: !next,
      offState: readOffState(),
      message: 'Không ghi được công tắc tự tắt Codex.',
    }
  }
  const st = applyGuard(limits, reserve)
  return {
    ok: true,
    guardOn: next,
    offState: st,
    message: next
      ? `Đã bật tự tắt Codex khi hạn mức 5 giờ còn ≤ ${reserve}%.`
      : 'Đã tắt chế độ tự tắt: Codex không tự dừng khi hạn mức thấp.',
  }
}

export function toggleWrite(sessionId: string): { ok: boolean; writeOn: boolean; message: string } {
  if (!isValidSessionId(sessionId)) {
    return { ok: false, writeOn: false, message: 'Chưa xác định được mã hội thoại hợp lệ.' }
  }
  const next = !readWriteMode(sessionId)
  const ok = writeWriteMode(sessionId, next)
  if (!ok) {
    return { ok: false, writeOn: !next, message: 'Không ghi được công tắc Đọc/Sửa của Codex.' }
  }
  return {
    ok: true,
    writeOn: next,
    message: next ? 'Đã bật chế độ Sửa: Codex được sửa file trong dự án ở hội thoại này.' : 'Đã chuyển về chế độ Chỉ đọc cho Codex.',
  }
}

export function togglePriority(sessionId: string): { ok: boolean; priorityOn: boolean; message: string } {
  if (!isValidSessionId(sessionId)) {
    return { ok: false, priorityOn: false, message: 'Chưa xác định được mã hội thoại hợp lệ.' }
  }
  const next = !readPriorityMode(sessionId)
  const ok = writePriorityMode(sessionId, next)
  if (!ok) {
    return { ok: false, priorityOn: !next, message: 'Không ghi được công tắc Ưu tiên Codex.' }
  }
  return {
    ok: true,
    priorityOn: next,
    message: next ? 'Đã bật Ưu tiên Codex: agent sẽ giao nhiều việc hơn (kể cả việc khó).' : 'Đã tắt Ưu tiên Codex.',
  }
}

export function saveRouterConfig(cfg: RouterConfig): boolean {
  return ensureWrite(CONFIG_PATH, JSON.stringify(cfg, null, 2) + '\n')
}

function resolveConversationTitle(id: string): string {
  if (!isValidSessionId(id)) return ''
  const geminiRoot = join(homedir(), '.gemini')
  const roots = [join(geminiRoot, 'antigravity-ide'), join(geminiRoot, 'antigravity')]

  // 1. Read user/agent title from annotations/<id>.pbtxt
  for (const r of roots) {
    try {
      const pbtxt = readFileSync(join(r, 'annotations', `${id}.pbtxt`), 'utf8')
      const m = pbtxt.match(/title:\s*"((?:\\.|[^"\\])*)"/)
      if (m && m[1]) {
        const unescaped = m[1].replace(/\\(["\\])/g, '$1').trim()
        if (unescaped) return unescaped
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
      const parsed = JSON.parse(firstLine)
      const content = typeof parsed?.content === 'string' ? parsed.content : ''
      const reqMatch = content.match(/<USER_REQUEST>([\s\S]*?)(?:<\/USER_REQUEST>|$)/)
      const body = (reqMatch ? reqMatch[1] : content).trim()
      const firstNonEmpty = body
        .split(/\r?\n/)
        .map((l: string) => l.replace(/^#+\s*/, '').trim())
        .find((l: string) => l.length > 0)
      if (firstNonEmpty) {
        return firstNonEmpty.length > 50 ? firstNonEmpty.slice(0, 49) + '…' : firstNonEmpty
      }
    } catch {
      // ignore
    } finally {
      if (fd !== undefined) {
        try { closeSync(fd) } catch {}
      }
    }
  }

  return ''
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
    const title = resolveConversationTitle(id)
    result.push({
      conversationId: id,
      title: title || undefined,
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
  try {
    const arr = JSON.parse(readFileSync(RECENT_SESSIONS_PATH, 'utf8'))
    if (Array.isArray(arr)) {
      for (const item of arr) pushIfValid(item)
    }
  } catch {
    // ignore
  }

  result.sort((a, b) => b.updatedAt - a.updatedAt)
  return result
}

const STALE_RUNNING_MS = 15 * 60 * 1000

export function readRunningTasks(): RunningTask[] {
  try {
    const arr = JSON.parse(readFileSync(RUNNING_PATH, 'utf8'))
    if (!Array.isArray(arr)) return []
    const now = Date.now()
    return arr.filter(
      (item): item is RunningTask =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.startedAt === 'number' &&
        now - item.startedAt < STALE_RUNNING_MS,
    )
  } catch {
    return []
  }
}
