#!/usr/bin/env node
// mcp-server.mjs - Stdio MCP server exposing `codex_delegate` for Antigravity IDE.
// Zero external dependencies (Node 18+ built-ins only) so the plugin works wherever it is copied.
import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, normalize, resolve, sep } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { buildPanelSnapshot, handleAppAction } from './app-backend.mjs'
import { readUnlockedClaudeAccounts, resolveClaudeTarget, sessionMaxAge, sessionState, updateRouterJson } from './claude-delegate.mjs'
import { healthyAccounts } from './codex-limits.mjs'
import { logActivity, shortId } from './logger.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP_URI = 'ui://codex-router/panel.html'
const APP_HTML_PATH = join(HERE, '..', 'app', 'panel.html')
const DATA_DIR = join(homedir(), '.gemini', 'codex-router')
const LEDGER_PATH = join(DATA_DIR, 'ledger.jsonl')
const CONFIG_PATH = join(DATA_DIR, 'config.json')
const API_ACCOUNTS = { bee: 'Beeknoee API', openai: 'OpenAI API', claude: 'Claude API' }
const CLAUDE_CLI_PATH = join(DATA_DIR, 'claude-cli.json')
const OFF_PATH = join(DATA_DIR, 'codex-off.txt')
const GUARD_PATH = join(DATA_DIR, 'codex-guard.txt')
const RUNNING_PATH = join(DATA_DIR, 'running.json')
const DEBUG_LOG_PATH = join(DATA_DIR, 'mcp-debug.jsonl')

const accountError = /\b(?:429|401)\b|rate[ _-]?limit|too many requests|usage[ _-]?limit|limit reached|(?:hit|reached) your (?:\w+ )*limit|quota|overloaded|capacity|credit balance|out of credits|unauthorized|invalid[ _-]api[ _-]key|authentication|token expired|login required|not logged in/i
const transientError = /\b(?:500|502|503|504)\b|bad gateway|service unavailable|gateway timeout|ECONNRESET|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|fetch failed|network error|socket hang up/i
const cancelled = /SIGTERM|SIGINT|\bcancell?ed\b|\buser (?:abort|interrupt)|\b(?:aborted|interrupted) by (?:the )?user\b|turn_aborted|AbortError/i
const badArgument = /(?:invalid|unexpected|unknown|unrecognized|missing|required|unsupported)(?: or incomplete)? (?:cli )?(?:arg|option|flag|value|command|subcommand)|^usage:\s*(?:codex|claude)\b|shell metacharacter|ERR_PARSE_ARGS|--[\w-]+ must be/im
const badPath = /(?:invalid|missing|unsupported) (?:workspace|path|cwd|directory)|outside (?:the )?workspace|path escapes|(?:workspace|path|cwd) (?:validation|is invalid|not found|does not exist)|must name a directory|no such file or directory|not a directory/i

export function classifyFailure(message, code, signal) {
  if ([2, 130, 143, 0xc000013a, -1073741510].includes(code) || signal) return null
  if (!message || cancelled.test(message) || badArgument.test(message) || badPath.test(message)) return null
  if (/\b(?:HTTP|status(?: code)?)[: ]+4(?!01|29)\d\d\b|invalid[_ -]request|invalid[_ -]argument|ERR_INVALID_ARG/i.test(message)) return null
  const account = message.match(accountError)
  if (account) return { reason: account[0], cooldownMs: 5 * 60 * 1000 }
  const transient = message.match(transientError)
  return transient ? { reason: transient[0], cooldownMs: 2 * 60 * 1000 } : null
}

// Managed CLI exits carry the decision without reclassifying model output or token counts.
export const UNAVAILABLE = 69
export const RETRYABLE = 75

export function aboveClaudeReserve(limits, reserve, now) {
  const active = window => window && (!window.resetsAt || window.resetsAt > now)
  if (active(limits?.s) && limits.s.used >= 100) return false
  return !(active(limits?.p) && 100 - limits.p.used <= reserve)
}

const TIERS = ['easy', 'medium', 'hard']
const DEFAULT_MODELS = {
  easy: 'gpt-6.1-terra',
  medium: 'gpt-6.2-sol',
  hard: 'gpt-6.2-astra',
}
const DEFAULT_WRITE_MODELS = {
  easy: 'gpt-6.2-sol',
  medium: 'gpt-6.2-astra',
  hard: 'gpt-6.2-astra',
}
const IS_WIN = process.platform === 'win32'
const STALE_RUNNING_MS = 15 * 60 * 1000

function updateRunningTasks(mutator) {
  try {
    updateRouterJson(RUNNING_PATH, [], stored => {
      const now = Date.now()
      const list = Array.isArray(stored) ? stored : []
      return mutator(list.filter(item => item && typeof item.startedAt === 'number' && now - item.startedAt < STALE_RUNNING_MS))
    })
  } catch {
    // non-fatal
  }
}

const DEBUG_ENABLED = process.env.CODEX_ROUTER_DEBUG === '1'

function debugLog(entry) {
  if (!DEBUG_ENABLED) return
  try {
    mkdirSync(DATA_DIR, { recursive: true })
    appendFileSync(DEBUG_LOG_PATH, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n')
  } catch {
    // non-fatal
  }
}

function normForCompare(p) {
  let abs = resolve(p)
  try {
    if (existsSync(abs)) abs = realpathSync(abs)
  } catch {
    // keep resolved path if realpath fails
  }
  abs = normalize(abs).replace(/[\\/]+$/, '')
  return IS_WIN ? abs.toLowerCase() : abs
}

function isInsideOrEqual(target, root) {
  const t = normForCompare(target)
  const r = normForCompare(root)
  if (!r) return false
  return t === r || t.startsWith(r + sep)
}

function readJsonSafe(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    return null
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

function readGuardOff() {
  try { return readFileSync(GUARD_PATH, 'utf8').trim() === 'off' } catch { return false }
}

function configuredApis(mode, tier) {
  const apis = []
  for (const [name, account] of Object.entries(API_ACCOUNTS)) {
    const cfg = readJsonSafe(join(DATA_DIR, `${name}-api.json`))
    if (typeof cfg?.apiKey !== 'string' || !cfg.apiKey.trim()) continue
    const priority = cfg.mode === 'priority' || (name === 'bee' && cfg.mode === 'primary')
    if (!priority && cfg.mode !== 'fallback') continue
    const selected = name === 'bee' ? cfg.activeModel : cfg.selectedModel
    const model = [cfg.routing?.[mode]?.[tier], selected, Array.isArray(cfg.models) && cfg.models[0]]
      .find(value => typeof value === 'string' && value.trim())?.trim()
    if (model) apis.push({ name, account, model, priority })
  }
  return apis
}

const API_CARD_IDS = { bee: 'bee', openai: 'openai-api', claude: 'claude-api' }

function readCardOrderPrefs() {
  const prefs = readJsonSafe(join(DATA_DIR, 'ui-prefs.json')) || {}
  const order = Array.isArray(prefs.cardOrder) ? prefs.cardOrder.filter(id => typeof id === 'string') : []
  const updatedAt = typeof prefs.orderUpdatedAt === 'number' && Number.isFinite(prefs.orderUpdatedAt) ? prefs.orderUpdatedAt : 0
  return { order, updatedAt }
}

function readCardOrder() {
  return readCardOrderPrefs().order
}

function preferredCliFromOrder(cfg, cardOrder) {
  const ci = cardOrder.indexOf('codex')
  const li = cardOrder.indexOf('claude')
  if (li >= 0 && (ci < 0 || li < ci)) return 'claude'
  if (ci >= 0 && (li < 0 || ci < li)) return 'codex'
  return cfg.active_cli_provider === 'claude' ? 'claude' : 'codex'
}

function selectCliProvider(cfg, session, succeeded) {
  const { order: cardOrder, updatedAt: orderUpdatedAt } = readCardOrderPrefs()
  const preferred = preferredCliFromOrder(cfg, cardOrder)
  const other = preferred === 'claude' ? 'codex' : 'claude'

  function availability(now) {
    const state = name => sessionState(readJsonSafe(join(DATA_DIR, name)), now)
    const claudeState = state('claude-session-accounts.json')
    const codexState = state('session-accounts.json')
    const limits = readJsonSafe(join(DATA_DIR, 'claude-limits-cache.json'))
    let claudeUnlocked = []
    try { claudeUnlocked = readUnlockedClaudeAccounts(DATA_DIR) } catch {}
    const reserve = readGuardOff() ? 0 : Number(cfg.reserve_percent ?? 30)
    const claudeHealthy = healthyAccounts(claudeUnlocked, 'claude', now)
    const claudeAvailable = claudeHealthy.some(account => {
      const cached = limits?.[account.configDir || 'default']?.limits
      return !Object.hasOwn(claudeState.cooldowns, account.id) && aboveClaudeReserve(cached, reserve, now)
    })

    const rawCodex = readJsonSafe(join(DATA_DIR, 'accounts.json'))?.accounts
    // An empty list means every account was removed. Only a missing list implies the default account.
    const codexUnlocked = Array.isArray(rawCodex)
      ? rawCodex.filter(a => a && typeof a.id === 'string' && a.locked !== true)
      : [{ id: 'default' }]
    const codexHealthy = healthyAccounts(codexUnlocked, 'codex', now)
    const codexAvailable = codexHealthy.some(a => !Object.hasOwn(codexState.cooldowns, a.id))
    return { claudeState, codexState, claudeAvailable, codexAvailable }
  }

  function forNewSession(now) {
    const { claudeState, codexState, claudeAvailable, codexAvailable } = availability(now)
    const avail = { claude: claudeAvailable, codex: codexAvailable }
    if (!avail[preferred] && avail[other]) return other
    if (cfg.account_strategy === 'sticky' || !avail[other]) return preferred

    // Include newly spawned delegates while they are still choosing their first account.
    const starting = sessionState({ inFlight: readJsonSafe(RUNNING_PATH) }, now).inFlight
    const load = (provider, reservations) => reservations.length + starting.filter(
      run => run.startingProvider === provider && !reservations.some(entry => entry.pid === run.pid)).length
    const loads = {
      codex: load('codex', codexState.inFlight),
      claude: load('claude', claudeState.inFlight),
    }
    // Follow top-to-bottom card drag order; only spill to the lower provider if the top one is busy and the lower one is idle.
    return loads[preferred] > 0 && loads[other] === 0 ? other : preferred
  }

  if (cfg.account_strategy === 'sticky' || session === 'unknown') return forNewSession(Date.now())
  let provider
  updateRouterJson(join(DATA_DIR, 'session-providers.json'), {}, stored => {
    const now = Date.now()
    const pin = stored?.sessions?.[session]
    const { claudeAvailable, codexAvailable } = availability(now)
    const avail = { claude: claudeAvailable, codex: codexAvailable }
    const pinFresh = pin?.updatedAt > now - sessionMaxAge && (!orderUpdatedAt || pin.updatedAt >= orderUpdatedAt)
    // Always return to the user's top-dragged preferred provider once it is available and idle;
    // only keep an existing pin when it still matches preferred or preferred is unavailable.
    const pinEligible = pinFresh && (
      (pin.provider === 'claude' && claudeAvailable) || (pin.provider === 'codex' && codexAvailable)
    ) && (pin.provider === preferred || !avail[preferred])
    provider = succeeded || (pinEligible ? pin.provider : forNewSession(now))
    const recent = Object.entries(stored?.sessions || {}).filter(([id, value]) => id !== session && value?.updatedAt > now - sessionMaxAge)
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, 49)
    // Never pin a temporary fallback/spillover provider so the session automatically returns to preferred once it recovers.
    if (provider !== preferred) return { sessions: Object.fromEntries(recent) }
    return { sessions: { [session]: { provider, updatedAt: now }, ...Object.fromEntries(recent) } }
  })
  return provider
}

function getWorkspaceRoots(args) {
  const roots = []
  if (Array.isArray(args._workspaces)) {
    for (const w of args._workspaces) {
      if (typeof w === 'string' && w.trim()) roots.push(w.trim())
    }
  }
  return roots
}

function resolveSessionId(args) {
  // Trust the session id injected via PreToolUse overwrite.
  if (typeof args._session === 'string' && /^[\w-]+$/.test(args._session)) {
    return { id: args._session, source: 'overwrite' }
  }
  return { id: 'unknown', source: 'none' }
}

function runDelegate(argv, prompt, onSpawn) {
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, argv, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    })
    if (typeof onSpawn === 'function' && child.pid) {
      try { onSpawn(child.pid) } catch {}
    }
    let stdout = ''
    let stderr = ''
    let settled = false
    let timeoutFallback
    const MAX_BYTES = 4 * 1024 * 1024
    let truncated = false

    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdin.on('error', () => {})

    child.stdout.on('data', (chunk) => {
      if (stdout.length < MAX_BYTES) {
        stdout += chunk
      } else {
        truncated = true
      }
    })
    child.stderr.on('data', (chunk) => {
      if (stderr.length < MAX_BYTES) stderr += chunk
    })

    const timer = setTimeout(() => {
      if (settled) return
      timeoutFallback = setTimeout(finishTimeout, 5000)
      try {
        if (IS_WIN) {
          if (child.pid) execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {})
        } else {
          child.kill('SIGTERM')
        }
      } catch {}
    }, 600000)

    function finishTimeout() {
      if (settled) return
      settled = true
      clearTimeout(timeoutFallback)
      resolvePromise({ code: 124, stdout, stderr: stderr + '\ncodex_delegate timed out after 600s', truncated })
    }

    child.on('error', (err) => {
      if (!settled && !timeoutFallback) {
        settled = true
        clearTimeout(timer)
        resolvePromise({ code: 127, stdout, stderr: err.message, truncated })
      }
    })

    child.on('close', (code, signal) => {
      if (timeoutFallback) {
        finishTimeout()
      } else if (!settled) {
        settled = true
        clearTimeout(timer)
        resolvePromise({ code: code ?? 1, stdout, stderr, truncated, cancelled: signal === 'SIGTERM' || signal === 'SIGINT' })
      }
    })

    child.stdin.end(prompt)
  })
}

async function handleCodexDelegate(args) {
  const startMs = Date.now()
  const tier = TIERS.includes(args.tier) ? args.tier : 'medium'
  const prompt = typeof args.prompt === 'string' ? args.prompt : ''
  const task = typeof args.task === 'string' ? args.task : ''
  const requestedCwd = typeof args.cwd === 'string' ? args.cwd.trim() : ''

  const sessionInfo = resolveSessionId(args)
  const workspaceRoots = getWorkspaceRoots(args)

  debugLog({
    event: 'codex_delegate_call',
    tier,
    task,
    requestedCwd,
    sessionSource: sessionInfo.source,
    sessionId: sessionInfo.id,
    workspaceRoots,
    hasOverwriteSession: typeof args._session === 'string',
    hasOverwriteWorkspaces: Array.isArray(args._workspaces),
  })

  if (!prompt.trim()) {
    return {
      isError: true,
      content: [{ type: 'text', text: 'codex_delegate: thiếu nội dung prompt.' }],
    }
  }

  // Enforce workspace boundary on cwd (especially critical when write mode is on).
  if (workspaceRoots.length === 0) {
    return {
      isError: true,
      content: [{
        type: 'text',
        text: 'codex_delegate: từ chối chạy vì không xác định được thư mục workspace hợp lệ (workspacePaths trống).',
      }],
    }
  }

  let targetCwd = workspaceRoots[0]
  if (requestedCwd) {
    targetCwd = isAbsolute(requestedCwd) ? resolve(requestedCwd) : resolve(workspaceRoots[0], requestedCwd)
  }

  // Always block access to ~/.gemini/codex-router flag directory.
  if (isInsideOrEqual(targetCwd, DATA_DIR) || isInsideOrEqual(DATA_DIR, targetCwd)) {
    return {
      isError: true,
      content: [{
        type: 'text',
        text: 'codex_delegate: từ chối chạy vì cwd chạm tới thư mục dữ liệu/cờ ~/.gemini/codex-router.',
      }],
    }
  }

  const allowed = workspaceRoots.some((root) => isInsideOrEqual(targetCwd, root))
  if (!allowed) {
    return {
      isError: true,
      content: [{
        type: 'text',
        text: `codex_delegate: từ chối chạy vì cwd ("${targetCwd}") nằm ngoài workspace đang mở (${workspaceRoots.join(', ')}).`,
      }],
    }
  }

  if (!existsSync(targetCwd) || !statSync(targetCwd).isDirectory()) {
    return {
      isError: true,
      content: [{
        type: 'text',
        text: `codex_delegate: thư mục cwd không tồn tại: "${targetCwd}".`,
      }],
    }
  }

  let writeOn = false
  let hasSessionWriteFlag = false
  if (sessionInfo.source === 'overwrite' && sessionInfo.id !== 'unknown') {
    try {
      writeOn = readFileSync(join(DATA_DIR, 'write-mode', `${sessionInfo.id}.txt`), 'utf8').trim() === 'on'
      hasSessionWriteFlag = true
    } catch {}
  }
  if (!hasSessionWriteFlag) {
    try {
      writeOn = readFileSync(join(DATA_DIR, 'write-mode-default.txt'), 'utf8').trim() === 'on'
    } catch {}
  }
  const modeKey = writeOn ? 'write' : 'read'
  const apis = configuredApis(modeKey, tier)
  const cfg = readJsonSafe(CONFIG_PATH) || {}
  const claudeCfg = readJsonSafe(CLAUDE_CLI_PATH) || {}
  const routes = providerRoutes(apis, readOffState(), cfg, claudeCfg, sessionInfo.id)
  const { res, failoverChain } = await runRoutes(routes, startMs, route =>
    runAttempt({ ...route, cfg, claudeCfg, tier, sessionInfo, task, targetCwd, writeOn, modeKey, prompt }))
  if (!res) {
    return {
      isError: false,
      content: [{
        type: 'text',
        text: '[codex is switched off by the user: nothing was sent to Codex. Do this task yourself and do not call codex_delegate again in this conversation unless the user turns Codex back on.]',
      }],
    }
  }

  const failover = failoverChain.length > 1 ? '\n[failover=' + failoverChain.join('->') + ']' : ''
  const cut = res.truncated ? '\n[output truncated at 4 MiB]' : ''
  const text = (res.stdout.trim() || res.stderr.trim() || `codex_delegate failed (exit ${res.code})`) + cut + failover
  return {
    isError: res.code !== 0,
    content: [{ type: 'text', text }],
  }
}

// Resolve CLI load and session pins only if the priority API did not handle the task.
export function* providerRoutes(apis, off, cfg, claudeCfg, session) {
  const priority = apis.find(api => api.priority)
  if (priority) yield { api: priority, provider: priority.name + '-api' }
  if (off === 'disabled') return
  const cardOrder = readCardOrder()
  const cardRank = name => {
    const idx = cardOrder.indexOf(API_CARD_IDS[name] || name)
    return idx >= 0 ? idx : 999
  }
  const fallbacks = apis.filter(api => !api.priority).sort((a, b) => cardRank(a.name) - cardRank(b.name))
  // Claude is on by default: a fresh install has no claude-cli.json yet.
  const claudeEnabled = claudeCfg.mode !== 'off'
  if (off === 'enabled' || (off === 'auto' && !fallbacks.length)) {
    const primary = claudeEnabled ? selectCliProvider(cfg, session) : 'codex'
    yield { provider: primary }
    if (claudeEnabled) yield { provider: primary === 'codex' ? 'claude' : 'codex', secondary: true }
  } else if (off === 'auto' && claudeEnabled) {
    // The automatic quota pause applies to Codex only.
    yield { provider: 'claude', secondary: true }
  }
  for (const api of fallbacks) yield { api, provider: api.name + '-api' }
}

export async function runRoutes(routes, startMs, attempt) {
  const failoverChain = []
  let res
  for (const route of routes) {
    if (res && Date.now() - startMs >= 120_000) break
    failoverChain.push(route.provider)
    const previous = res
    try {
      res = await attempt(route)
    } catch (error) {
      res = { code: 1, stdout: '', stderr: error.message }
    }
    // A CLI that never ran must not hide the earlier reply, such as the Codex pause notice.
    if (previous && !route.api && res.code === UNAVAILABLE && !res.cancelled) {
      res = previous
      continue
    }
    if (res.cancelled || res.code === 130 || res.code === 143) break
    if (route.api) {
      if (!res.code || /^Files changed:/m.test(res.stdout) || !classifyFailure(res.stderr, res.code)) break
    } else {
      const paused = !res.code && !res.stdout.trim().includes('\n') && /^\[codex is paused:/i.test(res.stdout.trim())
      if (!paused && res.code !== RETRYABLE && res.code !== UNAVAILABLE) break
    }
    if (Date.now() - startMs >= 120_000) break
  }
  return { res, failoverChain }
}

async function runAttempt({ api, provider, secondary, cfg, claudeCfg, tier, sessionInfo, task, targetCwd, writeOn, modeKey, prompt }) {
  const runId = randomUUID()
  let script, model, account
  const directApi = api && api.name !== 'bee'
  const argv = ['--tier', tier, '--session', sessionInfo.id, '--task', task,
    directApi ? '--cwd' : '--cd', targetCwd, '--ledger', LEDGER_PATH]
  if (api) {
    script = directApi ? 'api-delegate.mjs' : 'bee-delegate.mjs'
    account = api.account
    model = api.model
    if (directApi) argv.push('--provider', api.name, '--mode', modeKey, '--run-id', runId)
  } else {
    // One managed runner owns the account loop. Only MCP may advance to another provider.
    script = 'codex-delegate.mjs'
    argv.push('--mcp-route', secondary ? 'secondary' : 'primary', '--provider', provider, '--run-id', runId)
    if (provider === 'claude') {
      const target = resolveClaudeTarget(claudeCfg.routing, modeKey, tier)
      account = 'Claude CLI'
      model = target.model
      argv.push('--effort', target.effort)
    } else {
      account = 'Codex CLI'
      const target = cfg.routing?.[modeKey]?.[tier]
      const configured = (field) => [target?.[field], cfg[`${tier}_${field}`]]
        .find(value => typeof value === 'string' && value.trim() && !/["%&|<>^`\r\n\0]/.test(value))?.trim()
      model = configured('model') || (writeOn ? DEFAULT_WRITE_MODELS : DEFAULT_MODELS)[tier]
      const effort = configured('effort') || (writeOn ? 'high' : { easy: 'low', medium: 'medium', hard: 'high' }[tier])
      argv.push('--effort', effort)
    }
    if (cfg.reserve_percent !== undefined && cfg.reserve_percent !== '' && Number.isFinite(Number(cfg.reserve_percent))) {
      argv.push('--reserve', String(cfg.reserve_percent))
    }
  }
  argv.push('--model', model)

  updateRunningTasks((list) => [
    ...list,
    {
      id: runId,
      session: sessionInfo.id,
      tier,
      model,
      task: task || 'codex_delegate',
      account,
      startingProvider: provider,
      startedAt: Date.now(),
    },
  ])

  const t0 = Date.now()
  logActivity('mcp', 'delegate_start', { session: shortId(sessionInfo.id), tier, model, writeOn })
  let res
  let registered = false
  try {
    res = await runDelegate([join(HERE, script), ...argv], prompt, (pid) => {
      updateRunningTasks((list) => list.map(item => {
        if (item.id !== runId) return item
        registered = true
        return { ...item, pid }
      }))
    })
  } finally {
    updateRunningTasks((list) => {
      // Windows taskkill can return an ordinary failure code after the UI removes the task.
      if (registered && res?.code && !list.some(item => item.id === runId)) res.cancelled = true
      return list.filter(item => item.id !== runId)
    })
  }
  logActivity('mcp', 'delegate_end', {
    session: shortId(sessionInfo.id),
    tier,
    model,
    code: res.code,
    ms: Date.now() - t0,
  })
  // Do not overwrite the session's provider pin on a secondary failover; return to preferred once it recovers.
  if (api && res.code && res.stderr.trim()) res.stdout = res.stderr.trim() + '\n' + res.stdout
  return res
}

const TOOL_DEF = {
  name: 'codex_delegate',
  description:
    'Giao việc đọc, phân tích, review hoặc soạn nháp cho Codex CLI để tiết kiệm hạn mức Antigravity. ' +
    'Mặc định Codex chỉ đọc (read-only); công cụ không có tham số bật quyền sửa (chỉ người dùng bật được từ bảng điều khiển). ' +
    'Xem luật phân việc chi tiết trong rules của plugin codex-router.',
  inputSchema: {
    type: 'object',
    properties: {
      tier: {
        type: 'string',
        enum: TIERS,
        description: 'Mức độ khó: easy, medium hoặc hard.',
      },
      prompt: {
        type: 'string',
        description: 'Yêu cầu tự đủ ý cho Codex (Codex không thấy lịch sử hội thoại). Kết thúc bằng "Reply briefly."',
      },
      task: {
        type: 'string',
        description: 'Nhãn ngắn gọn mô tả công việc để ghi vào bảng thống kê.',
      },
      cwd: {
        type: 'string',
        description: 'Thư mục dự án Codex làm việc (bắt buộc nằm trong workspace đang mở; bỏ trống sẽ dùng thư mục gốc workspace).',
      },
    },
    required: ['tier', 'prompt'],
  },
}

const OPEN_PANEL_TOOL_DEF = {
  name: 'open_codex_router',
  title: 'Agent Router',
  description: 'Open the Agent Router control panel (switches, Codex & Antigravity quotas, real-time token ledger).',
  inputSchema: {
    type: 'object',
    properties: {},
  },
  _meta: {
    ui: { resourceUri: APP_URI },
    'com.google.antigravity/ui': {
      entrypoints: [
        { type: 'aux_pane', title: 'Agent Router' },
        { type: 'global', title: 'Agent Router' },
      ],
    },
  },
}

const APP_ACTION_TOOL_DEF = {
  name: 'codex_router_app_action',
  title: 'Agent Router UI Action',
  description: 'Internal app-only tool for the Agent Router control panel.',
  inputSchema: {
    type: 'object',
    properties: {
      action: { type: 'string' },
      tool: { type: 'string' },
      sessionId: { type: 'string' },
      scope: { type: 'string' },
      lang: { type: 'string' },
      card: { type: 'string' },
      order: { type: 'array', items: { type: 'string' } },
      compact: { type: 'boolean' },
      enabled: { type: 'boolean' },
      accountId: { type: 'string' },
      baseUrl: { type: 'string' },
      apiKey: { type: 'string' },
      mode: { type: 'string' },
      modelId: { type: 'string' },
      routing: { type: 'object' },
      reservePercent: { type: 'number' },
      runId: { type: 'string' },
      show: { type: 'boolean' },
      showCard: { type: 'boolean' },
      provider: { type: 'string' },
      model: { type: 'string' },
      addonId: { type: 'string' },
      enable: { type: 'boolean' },
    },
    required: ['action'],
  },
  _meta: {
    ui: { visibility: ['app'] },
  },
}

const APP_RESOURCE_DEF = {
  uri: APP_URI,
  name: 'Agent Router Control Panel',
  description: 'Interactive bilingual control panel for Agent Router.',
  mimeType: 'text/html;profile=mcp-app',
  _meta: {
    ui: { prefersBorder: false },
  },
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n')
}

async function handleRequest(req) {
  const { id, method, params } = req
  // Notifications have no id
  if (id === undefined || id === null) {
    return
  }

  try {
    if (method === 'initialize') {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: params?.protocolVersion || '2024-11-05',
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: 'codex-router', version: '0.1.6' },
        },
      })
      return
    }

    if (method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} })
      return
    }

    if (method === 'resources/list') {
      send({
        jsonrpc: '2.0',
        id,
        result: { resources: [APP_RESOURCE_DEF] },
      })
      return
    }

    if (method === 'resources/read') {
      if (params?.uri !== APP_URI) {
        send({
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `Unknown resource: ${params?.uri}` },
        })
        return
      }
      const html = readFileSync(APP_HTML_PATH, 'utf8')
      send({
        jsonrpc: '2.0',
        id,
        result: {
          contents: [
            {
              uri: APP_URI,
              mimeType: 'text/html;profile=mcp-app',
              text: html,
              _meta: { ui: { prefersBorder: false } },
            },
          ],
        },
      })
      return
    }

    if (method === 'tools/list') {
      send({
        jsonrpc: '2.0',
        id,
        result: { tools: [TOOL_DEF, OPEN_PANEL_TOOL_DEF, APP_ACTION_TOOL_DEF] },
      })
      return
    }

    if (method === 'tools/call') {
      const name = params?.name
      if (name === 'codex_delegate') {
        const result = await handleCodexDelegate(params?.arguments || {})
        send({ jsonrpc: '2.0', id, result })
        return
      }
      if (name === 'open_codex_router') {
        const snapshot = await buildPanelSnapshot()
        send({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: 'Opened Agent Router control panel.' }],
            structuredContent: snapshot,
          },
        })
        return
      }
      if (name === 'codex_router_app_action') {
        const snapshot = await handleAppAction(params?.arguments || {})
        send({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: snapshot.notice || 'OK' }],
            structuredContent: snapshot,
          },
        })
        return
      }
      send({
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: `Unknown tool: ${name}` },
      })
      return
    }

    send({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    })
  } catch (err) {
    logActivity('mcp', 'rpc_error', { method, message: err instanceof Error ? err.message : String(err) })
    send({
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err instanceof Error ? err.message : String(err) },
    })
  }
}

function startServer() {
  let pending = 0
  let stdinClosed = false

  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
  rl.on('line', (line) => {
    const trimmed = line.trim()
    if (!trimmed) return
    let req
    try {
      req = JSON.parse(trimmed)
    } catch {
      return
    }
    pending += 1
    void handleRequest(req).finally(() => {
      pending -= 1
      if (stdinClosed && pending === 0) process.exit(0)
    })
  })

  rl.on('close', () => {
    stdinClosed = true
    if (pending === 0) process.exit(0)
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) startServer()
