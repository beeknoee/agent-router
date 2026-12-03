#!/usr/bin/env node
// hooks.mjs - Synchronous Antigravity lifecycle hooks for codex-router.
// Usage:
//   node bin/hooks.mjs pre-tool-use
//   node bin/hooks.mjs pre-invocation
// Always prints valid JSON on stdout and finishes fast.
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, normalize, resolve, sep } from 'node:path'

const DATA_DIR = join(homedir(), '.gemini', 'codex-router')
const OFF_PATH = join(DATA_DIR, 'codex-off.txt')
const ACTIVE_SESSION_PATH = join(DATA_DIR, 'active-session.json')
const RECENT_SESSIONS_PATH = join(DATA_DIR, 'recent-sessions.json')
const HOOK_DEBUG_PATH = join(DATA_DIR, 'hook-debug.jsonl')
const DEBUG_ENABLED = process.env.CODEX_ROUTER_DEBUG === '1'
const IS_WIN = process.platform === 'win32'

const PRIORITY_NOTE =
  'Codex priority is ON (the user switched it on in Codex Router). Prefer Codex: hand it every read, search, analysis or drafting job that is clearly separable, from about 1k tokens of work, and give it the hard jobs too (hard bugs, architecture analysis, algorithm drafts, large diff reviews) with the hard tier instead of doing them yourself. You still decide, do the edits (unless write mode is on) and check the lines it cites. If it replies that Codex is switched off or paused, do the job yourself.'

const FILE_WRITE_TOOLS = new Set([
  'write_file',
  'edit_file',
  'write_to_file',
  'replace_file_content',
  'multi_replace_file_content',
  'delete_file',
  'create_file',
  'patch_file',
])

const SHELL_TOOLS = new Set([
  'run_command',
  'execute_command',
  'run_shell_command',
  'bash',
  'powershell',
  'terminal',
])

function normPath(p) {
  const resolved = normalize(resolve(String(p))).replace(/[\\/]+$/, '')
  return IS_WIN ? resolved.toLowerCase() : resolved
}

const DATA_DIR_NORM = normPath(DATA_DIR)

function pointsToDataDir(p) {
  if (typeof p !== 'string' || !p.trim()) return false
  const expanded = p.trim().replace(/^~(?=[\\/]|$)/, homedir())
  const n = normPath(expanded)
  return n === DATA_DIR_NORM || n.startsWith(DATA_DIR_NORM + sep)
}

function commandTouchesFlags(cmd) {
  if (typeof cmd !== 'string' || !cmd.trim()) return false
  // Check references to ~/.gemini/codex-router or specific flag files
  const lower = cmd.toLowerCase()
  const mentionsDataDir =
    lower.includes('.gemini\\codex-router') ||
    lower.includes('.gemini/codex-router') ||
    lower.includes(DATA_DIR_NORM)
  const mentionsFlagFile =
    /\b(codex-off\.txt|codex-guard\.txt|write-mode|codex-priority)\b/i.test(cmd)
  if (!mentionsDataDir && !mentionsFlagFile) return false

  // Block any shell command that writes/modifies/deletes those paths
  const looksMutating =
    /(?:>>?|\b(?:set-content|add-content|out-file|new-item|remove-item|del|erase|rm|mv|move-item|cp|copy-item|ren|rename-item|echo|printf|tee|sed\s+-i|perl\s+-i|writefilesync|appendfilesync|unlinksync|rmsync|mkdir|rmdir)\b)/i.test(cmd)
  return looksMutating || mentionsFlagFile
}

function recordDebug(entry) {
  if (!DEBUG_ENABLED) return
  try {
    mkdirSync(DATA_DIR, { recursive: true })
    appendFileSync(HOOK_DEBUG_PATH, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n')
  } catch {
    // ignore
  }
}

function recordActiveSession(input) {
  if (!input || typeof input.conversationId !== 'string' || !input.conversationId) return
  const now = Date.now()
  const entry = {
    conversationId: input.conversationId,
    workspacePaths: Array.isArray(input.workspacePaths) ? input.workspacePaths : [],
    updatedAt: now,
  }
  try {
    mkdirSync(DATA_DIR, { recursive: true })
    writeFileSync(ACTIVE_SESSION_PATH, JSON.stringify(entry))
    let recent = []
    try {
      const parsed = JSON.parse(readFileSync(RECENT_SESSIONS_PATH, 'utf8'))
      if (Array.isArray(parsed)) recent = parsed
    } catch {
      recent = []
    }
    const filtered = recent.filter((s) => s && s.conversationId && s.conversationId !== entry.conversationId)
    filtered.unshift(entry)
    writeFileSync(RECENT_SESSIONS_PATH, JSON.stringify(filtered.slice(0, 12)))
  } catch {
    // ignore
  }
}

function readOffState() {
  try {
    const v = readFileSync(OFF_PATH, 'utf8').trim()
    return v === 'disabled' || v === 'auto' ? v : 'enabled'
  } catch {
    return 'enabled'
  }
}

function readPriorityOn(conversationId) {
  if (!conversationId || !/^[\w-]+$/.test(conversationId)) return false
  try {
    const p = join(DATA_DIR, 'codex-priority', `${conversationId}.txt`)
    return readFileSync(p, 'utf8').trim() === 'on'
  } catch {
    return false
  }
}

function handlePreToolUse(input) {
  recordActiveSession(input)
  const toolName = String(input?.toolCall?.name || '')
  const toolArgs = input?.toolCall?.args && typeof input.toolCall.args === 'object' ? input.toolCall.args : {}

  recordDebug({
    event: 'PreToolUse',
    conversationId: input?.conversationId || '',
    stepIdx: input?.stepIdx ?? null,
    toolName,
    workspacePaths: input?.workspacePaths || [],
  })

  // 1. Block agent from modifying ~/.gemini/codex-router/ via file tools
  if (FILE_WRITE_TOOLS.has(toolName.toLowerCase())) {
    const candidateKeys = ['Path', 'path', 'TargetFile', 'targetFile', 'FilePath', 'filePath']
    for (const k of candidateKeys) {
      if (pointsToDataDir(toolArgs[k])) {
        return {
          decision: 'deny',
          reason: 'Không được phép chỉnh sửa trực tiếp thư mục cờ ~/.gemini/codex-router/. Chỉ người dùng mới được bật/tắt công tắc.',
        }
      }
    }
  }

  // 2. Block agent from modifying ~/.gemini/codex-router/ via shell commands
  if (SHELL_TOOLS.has(toolName.toLowerCase())) {
    const cmd = toolArgs.CommandLine ?? toolArgs.command ?? toolArgs.cmd ?? ''
    if (commandTouchesFlags(cmd)) {
      return {
        decision: 'deny',
        reason: 'Không được phép dùng lệnh terminal để sửa hoặc xoá file cờ trong ~/.gemini/codex-router/. Chỉ người dùng mới được bật/tắt công tắc.',
      }
    }
  }

  // 3. Inject authoritative conversationId & workspacePaths into codex_delegate MCP calls
  if (/codex_delegate$/i.test(toolName)) {
    const overwrite = {
      _session: typeof input?.conversationId === 'string' ? input.conversationId : '',
      _workspaces: Array.isArray(input?.workspacePaths) ? input.workspacePaths : [],
    }
    return {
      decision: 'allow',
      overwrite,
    }
  }

  return { decision: 'allow' }
}

function handlePreInvocation(input) {
  recordActiveSession(input)
  const conversationId = typeof input?.conversationId === 'string' ? input.conversationId : ''
  const invocationNum = typeof input?.invocationNum === 'number' ? input.invocationNum : null
  const initialNumSteps = typeof input?.initialNumSteps === 'number' ? input.initialNumSteps : null

  const priorityOn = readPriorityOn(conversationId)
  const offState = readOffState()
  // Only inject once per user turn: verified from real hook logs that invocationNum resets to 0 each turn.
  const isFirstOfTurn = invocationNum === 0
  const shouldInject = priorityOn && offState === 'enabled' && isFirstOfTurn

  recordDebug({
    event: 'PreInvocation',
    conversationId,
    invocationNum,
    initialNumSteps,
    priorityOn,
    offState,
    injected: shouldInject,
  })

  if (shouldInject) {
    return {
      injectSteps: [{ ephemeralMessage: PRIORITY_NOTE }],
    }
  }
  return {}
}

let raw = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (chunk) => {
  raw += chunk
})
process.stdin.on('end', () => {
  const mode = process.argv[2] || ''
  let input = {}
  try {
    input = raw.trim() ? JSON.parse(raw) : {}
  } catch {
    input = {}
  }

  let out = mode === 'pre-tool-use' ? { decision: 'allow' } : {}
  try {
    if (mode === 'pre-tool-use') out = handlePreToolUse(input)
    else if (mode === 'pre-invocation') out = handlePreInvocation(input)
  } catch {
    out = mode === 'pre-tool-use' ? { decision: 'allow' } : {}
  }
  process.stdout.write(JSON.stringify(out) + '\n')
})
