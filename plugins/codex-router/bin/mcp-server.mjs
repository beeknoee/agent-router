#!/usr/bin/env node
// mcp-server.mjs - Stdio MCP server exposing `codex_delegate` for Antigravity IDE.
// Zero external dependencies (Node 18+ built-ins only) so the plugin works wherever it is copied.
import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, normalize, resolve, sep } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { buildPanelSnapshot, handleAppAction } from './app-backend.mjs'
import { readUnlockedClaudeAccounts, resolveClaudeTarget, sessionMaxAge, sessionState, updateRouterJson } from './claude-delegate.mjs'
import { logActivity, shortId } from './logger.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP_URI = 'ui://codex-router/panel.html'
const APP_HTML_PATH = join(HERE, '..', 'app', 'panel.html')
const DATA_DIR = join(homedir(), '.gemini', 'codex-router')
const LEDGER_PATH = join(DATA_DIR, 'ledger.jsonl')
const CONFIG_PATH = join(DATA_DIR, 'config.json')
const BEE_API_PATH = join(DATA_DIR, 'bee-api.json')
const CLAUDE_CLI_PATH = join(DATA_DIR, 'claude-cli.json')
const OFF_PATH = join(DATA_DIR, 'codex-off.txt')
const RUNNING_PATH = join(DATA_DIR, 'running.json')
const DEBUG_LOG_PATH = join(DATA_DIR, 'mcp-debug.jsonl')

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
    return JSON.parse(readFileSync(path, 'utf8'))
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

function selectCliProvider(cfg, session) {
  const preferred = cfg.active_cli_provider === 'claude' ? 'claude' : 'codex'
  if (cfg.account_strategy === 'sticky') return preferred

  function forNewSession(now) {
    const state = name => sessionState(readJsonSafe(join(DATA_DIR, name)), now)
    const claude = state('claude-session-accounts.json')
    const limits = readJsonSafe(join(DATA_DIR, 'claude-limits-cache.json'))
    let unlocked
    try { unlocked = readUnlockedClaudeAccounts(DATA_DIR) } catch { return 'codex' }
    const available = unlocked.some(account => {
      const cached = limits?.[account.configDir || 'default']?.limits
      return !Object.hasOwn(claude.cooldowns, account.id) && ![cached?.p, cached?.s].some(
        window => window?.used >= 100 && window.resetsAt > now)
    })
    if (!available) return 'codex'
    const accounts = readJsonSafe(join(DATA_DIR, 'accounts.json'))?.accounts
    if (Array.isArray(accounts) && accounts.some(a => a?.id === 'default') && accounts.every(a => a?.locked === true)) return 'claude'

    // Include newly spawned delegates while they are still choosing their first account.
    const starting = sessionState({ inFlight: readJsonSafe(RUNNING_PATH) }, now).inFlight
    const load = (provider, reservations) => reservations.length + starting.filter(
      run => run.startingProvider === provider && !reservations.some(entry => entry.pid === run.pid)).length
    return load('codex', state('session-accounts.json').inFlight) > load('claude', claude.inFlight) ? 'claude' : preferred
  }

  if (session === 'unknown') return forNewSession(Date.now())
  let provider
  updateRouterJson(join(DATA_DIR, 'session-providers.json'), {}, stored => {
    const now = Date.now()
    const pin = stored?.sessions?.[session]
    provider = pin?.updatedAt > now - sessionMaxAge && ['codex', 'claude'].includes(pin.provider)
      ? pin.provider : forNewSession(now)
    const recent = Object.entries(stored?.sessions || {}).filter(([id, value]) => id !== session && value?.updatedAt > now - sessionMaxAge)
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, 49)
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

    child.on('close', (code) => {
      if (timeoutFallback) {
        finishTimeout()
      } else if (!settled) {
        settled = true
        clearTimeout(timer)
        resolvePromise({ code: code ?? 1, stdout, stderr, truncated })
      }
    })

    child.stdin.end(prompt)
  })
}

async function handleCodexDelegate(args) {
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

  if (!existsSync(targetCwd)) {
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
  const cfg = readJsonSafe(CONFIG_PATH) || {}
  const claudeCfg = readJsonSafe(CLAUDE_CLI_PATH) || {}
  const claudeEnabled = claudeCfg.mode === 'on' || claudeCfg.mode === 'primary' || claudeCfg.mode === 'fallback'
  const beeCfg = readJsonSafe(BEE_API_PATH) || {}
  const beeReady = typeof beeCfg.apiKey === 'string' && beeCfg.apiKey.trim().length > 0
  const routedBeeModel = beeCfg.routing?.[modeKey]?.[tier]
  const firstModel = Array.isArray(beeCfg.models) ? beeCfg.models[0] : undefined
  const beeModel = [routedBeeModel, beeCfg.activeModel, firstModel]
    .find(value => typeof value === 'string' && value.trim())?.trim()
  const useBeePrimary = beeCfg.mode === 'primary' && beeReady && Boolean(beeModel)

  if (!useBeePrimary && readOffState() === 'disabled') {
    return {
      isError: false,
      content: [{
        type: 'text',
        text: '[codex is switched off by the user: nothing was sent to Codex. Do this task yourself and do not call codex_delegate again in this conversation unless the user turns Codex back on.]',
      }],
    }
  }

  const runId = randomUUID()
  let script, model, account
  const argv = ['--tier', tier, '--session', sessionInfo.id, '--task', task, '--cd', targetCwd, '--ledger', LEDGER_PATH]
  const provider = useBeePrimary ? 'bee' : claudeEnabled ? selectCliProvider(cfg, sessionInfo.id) : 'codex'
  if (provider === 'bee') {
    script = 'bee-delegate.mjs'
    account = 'Beeknoee API'
    model = beeModel
  } else if (provider === 'claude') {
    const target = resolveClaudeTarget(claudeCfg.routing, modeKey, tier)
    script = 'claude-delegate.mjs'
    account = 'Claude CLI'
    model = target.model
    argv.push('--run-id', runId, '--effort', target.effort)
  } else {
    script = 'codex-delegate.mjs'
    const target = cfg.routing?.[modeKey]?.[tier]
    const configured = (field) => [target?.[field], cfg[`${tier}_${field}`]]
      .find(value => typeof value === 'string' && value.trim() && !/["%&|<>^`\r\n\0]/.test(value))?.trim()
    model = configured('model') || (writeOn ? DEFAULT_WRITE_MODELS : DEFAULT_MODELS)[tier]
    const effort = configured('effort') || (writeOn ? 'high' : { easy: 'low', medium: 'medium', hard: 'high' }[tier])
    argv.push('--run-id', runId, '--effort', effort)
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
  try {
    res = await runDelegate([join(HERE, script), ...argv], prompt, (pid) => {
      updateRunningTasks((list) =>
        list.map((item) => (item.id === runId ? { ...item, pid } : item)),
      )
    })
  } finally {
    updateRunningTasks((list) => list.filter((item) => item.id !== runId))
  }
  logActivity('mcp', 'delegate_end', {
    session: shortId(sessionInfo.id),
    tier,
    model,
    code: res.code,
    ms: Date.now() - t0,
  })
  const cut = res.truncated ? '\n[output truncated at 4 MiB]' : ''
  const text = (res.stdout.trim() || res.stderr.trim() || `codex_delegate failed (exit ${res.code})`) + cut

  return {
    isError: res.code !== 0,
    content: [{ type: 'text', text }],
  }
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
