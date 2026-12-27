#!/usr/bin/env node
// hooks.mjs - Synchronous Antigravity lifecycle hooks for codex-router.
// Usage:
//   node bin/hooks.mjs pre-tool-use
//   node bin/hooks.mjs pre-invocation
// Always prints valid JSON on stdout and finishes fast.
import { appendFileSync, closeSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, normalize, resolve, sep } from 'node:path'
import { logActivity, shortId } from './logger.mjs'

const DATA_DIR = join(homedir(), '.gemini', 'codex-router')
const OFF_PATH = join(DATA_DIR, 'codex-off.txt')
const PRIORITY_DEFAULT_PATH = join(DATA_DIR, 'codex-priority-default.txt')
const WRITE_DEFAULT_PATH = join(DATA_DIR, 'write-mode-default.txt')
const ACTIVE_SESSION_PATH = join(DATA_DIR, 'active-session.json')
const RECENT_SESSIONS_PATH = join(DATA_DIR, 'recent-sessions.json')
const HOOK_DEBUG_PATH = join(DATA_DIR, 'hook-debug.jsonl')
const DEBUG_ENABLED = process.env.CODEX_ROUTER_DEBUG === '1'
const IS_WIN = process.platform === 'win32'

function readJsonQuiet(filePath) {
  try {
    return JSON.parse(readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '')) || {}
  } catch {
    return {}
  }
}

function modelLabel(entry) {
  if (typeof entry === 'string') return entry.trim()
  if (entry && typeof entry.model === 'string') return entry.model.trim()
  return ''
}

// Without a saved list, the default account exists and is unlocked. An empty list means no accounts.
function hasUnlockedAccount(fileName) {
  const { accounts } = readJsonQuiet(join(DATA_DIR, fileName))
  return !Array.isArray(accounts) || accounts.some(a => typeof a?.id === 'string' && a.locked !== true)
}

// Claude is on by default: a fresh install has no claude-cli.json yet.
function claudeCliReady() {
  return readJsonQuiet(join(DATA_DIR, 'claude-cli.json')).mode !== 'off' && hasUnlockedAccount('claude-accounts.json')
}

function describeApi(modeKey, wantFallback) {
  for (const [name, label] of [['bee', 'Beeknoee API'], ['openai', 'OpenAI API'], ['claude', 'Claude API']]) {
    const cfg = readJsonQuiet(join(DATA_DIR, name + '-api.json'))
    const priority = cfg.mode === 'priority' || (name === 'bee' && cfg.mode === 'primary')
    if (wantFallback ? cfg.mode !== 'fallback' : !priority) continue
    if (typeof cfg.apiKey !== 'string' || !cfg.apiKey.trim()) continue
    const selected = name === 'bee' ? cfg.activeModel : cfg.selectedModel
    const tiers = cfg.routing?.[modeKey] || {}
    const hard = modelLabel(tiers.hard) || selected || cfg.models?.[0] || ''
    const med = modelLabel(tiers.medium) || selected || cfg.models?.[0] || ''
    if (!hard && !med) continue
    return med && med !== hard ? `${label} (hard: ${hard}, medium: ${med})` : `${label} (${hard || med})`
  }
  return ''
}

function describeActiveRoute(writeOn, offState) {
  const modeKey = writeOn ? 'write' : 'read'
  // 1. Priority API
  const priorityApi = describeApi(modeKey, false)
  if (priorityApi) return priorityApi
  // 2. CLI provider based on top-to-bottom drag order (cardOrder)
  const prefs = readJsonQuiet(join(DATA_DIR, 'ui-prefs.json'))
  const order = Array.isArray(prefs.cardOrder) ? prefs.cardOrder : []
  const claudeCfg = readJsonQuiet(join(DATA_DIR, 'claude-cli.json'))
  // The automatic quota pause applies to Codex only.
  const codexReady = offState !== 'auto' && hasUnlockedAccount('accounts.json')
  const ci = order.indexOf('codex')
  const li = order.indexOf('claude')
  const claudeFirst = li >= 0 && (ci < 0 || li < ci)
  if (claudeCliReady() && (claudeFirst || !codexReady)) {
    const tiers = claudeCfg.routing?.[modeKey] || {}
    const hard = modelLabel(tiers.hard) || 'claude-opus-5-6'
    const med = modelLabel(tiers.medium) || 'claude-sonnet-5-6'
    return med !== hard ? `Claude CLI (hard: ${hard}, medium: ${med})` : `Claude CLI (${hard})`
  }
  // 3. Fallback API when no CLI can take the task
  const fallbackApi = codexReady ? '' : describeApi(modeKey, true)
  if (fallbackApi) return fallbackApi
  const cfg = readJsonQuiet(join(DATA_DIR, 'config.json'))
  const tiers = cfg.routing?.[modeKey] || {}
  const hard = modelLabel(tiers.hard) || cfg.hard_model || 'gpt-6.3-astra'
  const med = modelLabel(tiers.medium) || cfg.medium_model || hard
  return med !== hard ? `Codex CLI (hard: ${hard}, medium: ${med})` : `Codex CLI (${hard})`
}

function buildPreInvocationNote(priorityOn, writeOn, offState) {
  const route = describeActiveRoute(writeOn, offState)
  const routeHint = `codex_delegate currently routes to ${route} — ALWAYS call codex_delegate whenever delegating to Codex, Claude (Opus/Sonnet/Haiku), or configured APIs.`
  if (priorityOn && writeOn) {
    return `Agent Router Priority AND WRITE MODE are both ON for this conversation (${routeHint}). The user explicitly wants to delegate token-heavy work to save Antigravity quota. Act as Tech Lead / Reviewer and proactively call codex_delegate FIRST for any well-defined, safe, token-heavy work: multi-file reading/analysis, feature implementation, creating/editing code files, refactoring, and writing tests (use tier=hard for coding/complex tasks, medium for focused edits/analysis). Keep only quick 1-2 line fixes, security-sensitive tasks, irreversible actions, and final git diff + build/test verification for yourself.`
  }
  if (writeOn) {
    return `Agent Router WRITE MODE is ON for this conversation (${routeHint}). For well-defined, safe implementation tasks (creating/editing code files, writing features/tests, refactoring), proactively delegate to codex_delegate (tier=hard or medium) instead of doing many read_file/write_file/edit_file calls yourself. Then review git diff and run build/tests to verify.`
  }
  return `Agent Router Priority is ON (mode=read-only; ${routeHint}). Proactively call codex_delegate FIRST for any separable, safe, token-heavy work: exploring the repo, reading >= 2 files or long files, tracing flows, auditing, reviewing diffs, or drafting code/tests as text/patches. Batch related questions in one call, verify cited paths/lines, and apply edits yourself.`
}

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
    /\b(codex-off\.txt|codex-guard\.txt|codex-priority-default\.txt|write-mode-default\.txt|write-mode|codex-priority)\b/i.test(cmd)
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

const INTERNAL_SYSTEM_PREFIX = /^The following is a <SYSTEM_MESSAGE>\b/i

function isInternalSystemSession(input) {
  const tp = typeof input?.transcriptPath === 'string' ? input.transcriptPath : ''
  if (!tp) return false
  let fd
  try {
    fd = openSync(tp, 'r')
    const buf = Buffer.alloc(2048)
    const bytes = readSync(fd, buf, 0, buf.length, 0)
    if (bytes <= 0) return false
    const firstLine = buf.subarray(0, bytes).toString('utf8').split('\n')[0] || ''
    if (!firstLine.startsWith('{')) return false
    if (
      firstLine.includes('"type":"SYSTEM_MESSAGE"') ||
      firstLine.includes('"source":"SYSTEM"') ||
      firstLine.includes('The following is a <SYSTEM_MESSAGE>')
    ) {
      return true
    }
    const parsed = JSON.parse(firstLine)
    if (parsed?.source === 'SYSTEM' || parsed?.type === 'SYSTEM_MESSAGE') {
      return true
    }
    const content = typeof parsed?.content === 'string' ? parsed.content.trim() : ''
    if (!content) return false
    if (!content.includes('<USER_REQUEST>') && INTERNAL_SYSTEM_PREFIX.test(content)) {
      return true
    }
  } catch {
    // ignore
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd) } catch {}
    }
  }
  return false
}

function recordActiveSession(input, promoteActive = false) {
  if (!input || typeof input.conversationId !== 'string' || !input.conversationId) return
  if (isInternalSystemSession(input)) return
  const now = Date.now()
  const entry = {
    conversationId: input.conversationId,
    workspacePaths: Array.isArray(input.workspacePaths) ? input.workspacePaths : [],
    updatedAt: now,
  }
  try {
    mkdirSync(DATA_DIR, { recursive: true })
    if (promoteActive) {
      writeFileSync(ACTIVE_SESSION_PATH, JSON.stringify(entry))
    }
    let recent = []
    try {
      const parsed = JSON.parse(readFileSync(RECENT_SESSIONS_PATH, 'utf8'))
      if (Array.isArray(parsed)) recent = parsed
    } catch {
      recent = []
    }
    if (promoteActive) {
      const filtered = recent.filter((s) => s && s.conversationId && s.conversationId !== entry.conversationId)
      filtered.unshift(entry)
      writeFileSync(RECENT_SESSIONS_PATH, JSON.stringify(filtered.slice(0, 12)))
    } else if (!recent.some((s) => s && s.conversationId === entry.conversationId)) {
      recent.push(entry)
      writeFileSync(RECENT_SESSIONS_PATH, JSON.stringify(recent.slice(0, 12)))
    }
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

function hasActiveApi(offState, writeOn) {
  return ['bee', 'openai', 'claude'].some(name => {
    try {
      const cfg = JSON.parse(readFileSync(join(DATA_DIR, name + '-api.json'), 'utf8').replace(/^\uFEFF/, ''))
      if (cfg.mode !== 'priority' && !(name === 'bee' && cfg.mode === 'primary') &&
          !(offState === 'auto' && cfg.mode === 'fallback')) return false
      const selected = name === 'bee' ? cfg.activeModel : cfg.selectedModel
      const tiers = cfg.routing?.[writeOn ? 'write' : 'read']
      return typeof cfg.apiKey === 'string' && cfg.apiKey.trim() &&
        [selected, cfg.models?.[0], tiers?.easy, tiers?.medium, tiers?.hard].some(id => typeof id === 'string' && id.trim())
    } catch { return false }
  })
}

function readFlagOrDefault(sessionFile, defaultFile) {
  if (sessionFile) {
    try {
      return readFileSync(sessionFile, 'utf8').trim() === 'on'
    } catch {
      // fall through to global default
    }
  }
  try {
    return readFileSync(defaultFile, 'utf8').trim() === 'on'
  } catch {
    return false
  }
}

function readPriorityOn(conversationId) {
  const sessionFile = conversationId && /^[\w-]+$/.test(conversationId)
    ? join(DATA_DIR, 'codex-priority', `${conversationId}.txt`)
    : ''
  return readFlagOrDefault(sessionFile, PRIORITY_DEFAULT_PATH)
}

function readWriteOn(conversationId) {
  const sessionFile = conversationId && /^[\w-]+$/.test(conversationId)
    ? join(DATA_DIR, 'write-mode', `${conversationId}.txt`)
    : ''
  return readFlagOrDefault(sessionFile, WRITE_DEFAULT_PATH)
}

function handlePreToolUse(input) {
  // Never steal active-session focus during background tool calls; only register unknown sessions.
  recordActiveSession(input, false)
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
  const conversationId = typeof input?.conversationId === 'string' ? input.conversationId : ''
  const invocationNum = typeof input?.invocationNum === 'number' ? input.invocationNum : null
  const initialNumSteps = typeof input?.initialNumSteps === 'number' ? input.initialNumSteps : null

  const priorityOn = readPriorityOn(conversationId)
  const writeOn = readWriteOn(conversationId)
  const offState = readOffState()
  // Never tell the agent to delegate when no account or API can take the task.
  // While enabled, a fallback API also counts: it runs when no CLI is available.
  const routerActive = hasActiveApi(offState === 'enabled' ? 'auto' : offState, writeOn) ||
    (offState !== 'disabled' && claudeCliReady()) ||
    (offState === 'enabled' && hasUnlockedAccount('accounts.json'))
  // Only promote active session & inject once per user turn (invocationNum === 0 = user just sent a message).
  const isFirstOfTurn = invocationNum === 0
  recordActiveSession(input, isFirstOfTurn)
  const shouldInject = (priorityOn || writeOn) && routerActive && isFirstOfTurn

  recordDebug({
    event: 'PreInvocation',
    conversationId,
    invocationNum,
    initialNumSteps,
    priorityOn,
    writeOn,
    offState,
    injected: shouldInject,
  })

  if (shouldInject) {
    const note = buildPreInvocationNote(priorityOn, writeOn, offState)
    logActivity('hook', 'pre_invocation', {
      session: shortId(conversationId),
      priorityOn,
      writeOn,
      offState,
      injected: true,
    })
    return {
      injectSteps: [{ ephemeralMessage: note }],
    }
  }
  if (isFirstOfTurn) {
    logActivity('hook', 'pre_invocation', {
      session: shortId(conversationId),
      priorityOn,
      writeOn,
      offState,
      injected: false,
    })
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
