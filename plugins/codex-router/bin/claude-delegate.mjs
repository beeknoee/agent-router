#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { appendFileSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { healthyAccounts } from './codex-limits.mjs'

const efforts = ['low', 'medium', 'high', 'xhigh', 'max']
const defaultModels = { easy: 'haiku', medium: 'claude-sonnet-5', hard: 'claude-opus-5' }
const readEfforts = { easy: 'low', medium: 'medium', hard: 'high' }
const rateLimitError = /rate.?limit|too many requests|\b429\b|usage.?limit|limit reached|(?:hit|reached) your (?:\w+ )*limit|insufficient_quota|quota exceeded/i
export const sessionMaxAge = 7 * 24 * 60 * 60 * 1000

export function resolveClaudeTarget(routing, mode, tier) {
  const entry = routing?.[mode]?.[tier]
  const model = typeof entry === 'string' ? entry : entry?.model
  const defaultModel = mode === 'write' && tier === 'easy' ? defaultModels.medium : defaultModels[tier]
  const defaultEffort = mode === 'write' ? 'high' : readEfforts[tier]
  return {
    model: (typeof model === 'string' && model.trim()) || defaultModel,
    effort: efforts.includes(entry?.effort) ? entry.effort : defaultEffort,
  }
}

function readJson(path, missing) {
  try { return JSON.parse(readFileSync(path, 'utf8')) } catch (error) {
    if (error.code === 'ENOENT') return missing
    throw error
  }
}

function optionalConfig(dir, name) {
  try { return readJson(join(dir, name), {}) } catch { return {} }
}

// The last CLI in the chain owns the Bee fallback, so Bee is attempted at most once.
export async function runCliFallback(from, args, prompt, writeOn, reason) {
  const dir = dirname(args.ledger)
  const mode = writeOn ? 'write' : 'read'
  const argv = ['--tier', args.tier, '--session', args.session, '--task', args.task || '',
    '--ledger', args.ledger, '--cd', args.cd]
  let provider
  if (!args['no-cross-fallback']) {
    if (from === 'claude') {
      provider = 'codex'
    } else {
      const cfg = optionalConfig(dir, 'claude-cli.json')
      // Claude is on by default: a fresh install has no claude-cli.json yet.
      if (cfg?.mode !== 'off') {
        provider = 'claude'
        const target = resolveClaudeTarget(cfg?.routing, mode, args.tier)
        argv.push('--model', target.model, '--effort', target.effort)
      }
    }
  }
  if (provider) {
    argv.push('--no-cross-fallback', '--run-id', args['run-id'] || '')
  } else {
    const bee = optionalConfig(dir, 'bee-api.json')
    if (bee?.mode !== 'fallback' || typeof bee.apiKey !== 'string' || !bee.apiKey.trim()) return null
    const model = [bee.routing?.[mode]?.[args.tier], bee.activeModel, bee.models?.[0]]
      .find(value => typeof value === 'string' && value.trim())
    if (!model) return null
    argv.push('--model', model.trim())
    provider = 'bee'
  }
  if (args['run-id']) {
    try {
      const account = { codex: 'Codex CLI', claude: 'Claude CLI', bee: 'Beeknoee API' }[provider]
      updateRouterJson(join(dir, 'running.json'), [], list =>
        list.map(item => item?.id === args['run-id'] ? { ...item, startingProvider: undefined, account } : item))
    } catch {}
  }
  const script = fileURLToPath(new URL('./' + provider + '-delegate.mjs', import.meta.url))
  console.log(`[fallback -> ${provider} (${reason})]`)
  const child = spawn(process.execPath, [script, ...argv], { stdio: ['pipe', 'inherit', 'inherit'], windowsHide: true })
  child.stdin.on('error', () => {})
  child.stdin.end(prompt)
  const [code] = await once(child, 'close')
  return code ?? 1
}

function cliDisabled(dir) {
  try { return readFileSync(join(dir, 'codex-off.txt'), 'utf8').trim() === 'disabled' } catch { return false }
}

// Acquire an exclusive staging file. Renaming it publishes a complete update and releases the lock.
export function updateRouterJson(path, initial, update) {
  mkdirSync(dirname(path), { recursive: true })
  const lock = path + '.lock'
  const deadline = Date.now() + 2000
  for (;;) {
    try {
      writeFileSync(lock, '', { flag: 'wx' })
      break
    } catch (error) {
      if (error.code !== 'EEXIST' || Date.now() >= deadline) throw error
      const stat = statSync(lock, { throwIfNoEntry: false })
      if (stat && Date.now() - stat.mtimeMs > 60000) {
        try { unlinkSync(lock) } catch {}
      } else {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
      }
    }
  }
  try {
    writeFileSync(lock, JSON.stringify(update(readJson(path, initial))) + '\n', 'utf8')
    renameSync(lock, path)
  } catch (error) {
    unlinkSync(lock)
    throw error
  }
}

export function orderTimestamp(store) {
  return Number.isFinite(store?.orderUpdatedAt) ? store.orderUpdatedAt : 0
}

// Accounts keep the user's top-to-bottom drag order (#1 -> #2 -> #3...), which is the priority order.
export function readClaudeAccountsStore(dir) {
  const store = readJson(join(dir, 'claude-accounts.json'), { accounts: [] })
  if (!Array.isArray(store?.accounts)) throw new Error('Invalid Claude accounts store.')
  const accounts = []
  for (const entry of store.accounts) {
    const id = entry?.id
    if (typeof id !== 'string' || !/^[\w-]+$/.test(id) || accounts.some(a => a.id === id)) continue
    if (id !== 'default' && accounts.filter(a => a.id !== 'default').length >= 9) continue
    accounts.push({
      id, locked: entry.locked === true,
      configDir: id === 'default' ? '' : (typeof entry.configDir === 'string' && entry.configDir.trim()) || join(dir, 'claude-profiles', id),
    })
  }
  if (!accounts.some(a => a.id === 'default')) accounts.unshift({ id: 'default', locked: false, configDir: '' })
  accounts.forEach((account, i) => { account.label = 'Claude #' + (i + 1) })
  return {
    activeId: accounts.some(a => a.id === store.activeId) ? store.activeId : 'default',
    orderUpdatedAt: orderTimestamp(store),
    accounts,
  }
}

export function readUnlockedClaudeAccounts(dir) {
  return readClaudeAccountsStore(dir).accounts.filter(a => !a.locked)
}

function liveProcess(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

export function sessionState(stored, now) {
  const recent = Object.entries(stored?.sessions || {}).filter(([, pin]) => pin?.updatedAt > now - sessionMaxAge)
    .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
  return {
    sessions: Object.fromEntries(recent.slice(0, 50)),
    cooldowns: Object.fromEntries(Object.entries(stored?.cooldowns || {}).filter(([, until]) => until > now)),
    inFlight: (Array.isArray(stored?.inFlight) ? stored.inFlight : [])
      .filter(entry => entry?.startedAt > now - 15 * 60 * 1000 && liveProcess(entry.pid)),
  }
}

export function routingSession(session) {
  return session && session !== 'unknown' && /^[\w-]+$/.test(session) ? session : ''
}

export function smartCandidates(pool, store, session, now, orderUpdatedAt = 0) {
  const recent = Object.entries(store.sessions)
    .filter(([key, pin]) => key !== session && pin.updatedAt > now - 30 * 60 * 1000)
  const candidates = pool.map(acc => ({
    acc,
    inFlightCount: store.inFlight.filter(entry => entry.accountId === acc.id).length,
    recentPins: recent.filter(([, pin]) => pin.accountId === acc.id).length,
  }))
  // Dragging accounts into a new order overrides the pins made before it.
  const pin = session ? store.sessions[session] : undefined
  const outdated = orderUpdatedAt > 0 && pin?.updatedAt < orderUpdatedAt
  const pinned = pin && !outdated ? pool.find(acc => acc.id === pin.accountId) : undefined
  // Older reservations without a session also count as another session's work.
  const conflict = pinned && store.inFlight.some(entry =>
    entry.accountId === pinned.id && (!entry.session || entry.session !== session))
  const move = conflict && candidates.some(item => item.inFlightCount === 0)
  return { candidates, pinned: move ? undefined : pinned }
}

function selectAccount(dir, store, smart, session, attempted, now) {
  const { activeId, orderUpdatedAt, accounts } = readClaudeAccountsStore(dir)
  const pool = healthyAccounts(
    accounts.filter(a => !a.locked && !attempted.has(a.id) && !Object.hasOwn(store.cooldowns, a.id)), 'claude', now)
  if (!smart) return pool.find(a => a.id === activeId) ?? pool[0]
  const { candidates, pinned } = smartCandidates(pool, store, session, now, orderUpdatedAt)
  if (pinned) return pinned
  // Stable sort retains top-to-bottom drag order among equally idle accounts.
  candidates.sort((a, b) => a.inFlightCount - b.inFlightCount)
  return candidates[0]?.acc
}

function reserveAccount(dir, path, smart, sessionId, attempted) {
  const session = routingSession(sessionId)
  let selected
  try {
    updateRouterJson(path, {}, stored => {
      const now = Date.now()
      const state = sessionState(stored, now)
      selected = selectAccount(dir, state, smart, session, attempted, now)
      if (selected) {
        state.inFlight.push({ pid: process.pid, accountId: selected.id, session, startedAt: now })
        if (smart && session) {
          const previous = Object.entries(state.sessions).filter(([id]) => id !== session).slice(0, 49)
          state.sessions = { [session]: { accountId: selected.id, updatedAt: now }, ...Object.fromEntries(previous) }
        }
      }
      return state
    })
  } catch {
    // Lock contention: route from the last published snapshot without overwriting another writer.
    const now = Date.now()
    selected = selectAccount(dir, sessionState(readJson(path, {}), now), smart, session, attempted, now)
  }
  return selected
}

function finishAttempt(path, accountId, rateLimited) {
  try {
    updateRouterJson(path, {}, stored => {
      const now = Date.now()
      const state = sessionState(stored, now)
      state.inFlight = state.inFlight.filter(entry => entry.pid !== process.pid)
      if (rateLimited) state.cooldowns = { ...state.cooldowns, [accountId]: now + 5 * 60 * 1000 }
      return state
    })
  } catch { /* Lock fallback runs without publishing state. */ }
}

function writeEnabled(dir, session) {
  if (routingSession(session)) {
    try { return readFileSync(join(dir, 'write-mode', session + '.txt'), 'utf8').trim() === 'on' } catch {}
  }
  try { return readFileSync(join(dir, 'write-mode-default.txt'), 'utf8').trim() === 'on' } catch {}
  return false
}

async function runAccount(account, argv, cd, prompt) {
  const child = spawn('claude', argv, {
    shell: process.platform === 'win32', cwd: cd, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
    env: account.configDir ? { ...process.env, CLAUDE_CONFIG_DIR: account.configDir } : process.env,
  })
  let stdout = '', stderr = ''
  child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk })
  child.stderr.setEncoding('utf8').on('data', chunk => { stderr = (stderr + chunk).slice(-65536) })
  child.stdin.on('error', () => {})
  child.stdin.end(prompt)
  const [code] = await once(child, 'close')
  let response
  try { response = JSON.parse(stdout) } catch {}
  const result = typeof response?.result === 'string' ? response.result : ''
  const failed = code !== 0 || response?.is_error === true || !result.trim()
  const diagnostic = [result, response?.message, response?.status, response?.status_code, JSON.stringify(response?.error),
    JSON.stringify(response?.errors), stderr, response ? '' : stdout].filter(Boolean).join('\n')
  return {
    response, failed, rateLimited: failed && rateLimitError.test(diagnostic),
    unavailable: process.platform === 'win32' && (code === 9009 || /'claude' is not recognized/i.test(stderr)),
    result: result || '[claude error] ' + (diagnostic.trim() || 'Claude returned no result.'),
  }
}

async function main() {
  const { values: args } = parseArgs({
    options: { ...Object.fromEntries(['tier', 'session', 'task', 'cd', 'ledger', 'model', 'effort', 'run-id']
      .map(name => [name, { type: 'string' }])), 'no-cross-fallback': { type: 'boolean' } },
  })
  const tier = ['easy', 'medium', 'hard'].includes(args.tier) ? args.tier : 'medium'
  const session = args.session || 'unknown'
  const ledger = args.ledger || join(homedir(), '.gemini', 'codex-router', 'ledger.jsonl')
  const dir = dirname(ledger)
  const path = join(dir, 'claude-session-accounts.json')
  if (cliDisabled(dir)) {
    console.log('[CLI routing is switched off by the user.]')
    return
  }
  const writeOn = writeEnabled(dir, session)
  const mode = writeOn ? 'write' : 'read-only'
  const defaults = resolveClaudeTarget(undefined, writeOn ? 'write' : 'read', tier)
  const model = args.model || defaults.model
  const effort = args.effort === undefined ? defaults.effort : efforts.find(level => level === args.effort)
  const guard = writeOn
    ? 'Edit only task-related files inside the working folder. Do not delete files, install packages, or run git commit, push, or reset. List changed files in your reply.'
    : 'Work read-only. Do not create, edit, move, or delete files or run commands that change state. Show proposed edits in your reply.'

  process.stdin.setEncoding('utf8')
  let prompt = ''
  for await (const chunk of process.stdin) prompt += chunk

  const started = Date.now()
  let account, attempt, fallbackReason
  try {
    if (!prompt.trim()) throw new Error('Empty prompt on stdin.')
    const isWin = process.platform === 'win32'
    if (isWin && /["%&|<>^\x60\r\n\0!]/.test(model)) throw new Error('Invalid shell metacharacter in model name.')
    const modelArg = isWin && /[\s()]/.test(model) ? '"' + model + '"' : model
    const argv = ['-p', '--output-format', 'json', '--no-session-persistence', '--model', modelArg,
      '--permission-mode', writeOn ? 'acceptEdits' : 'plan',
      '--allowedTools', writeOn ? 'Read,Grep,Glob,LS,Edit,Write,MultiEdit' : 'Read,Grep,Glob,LS']
    if (effort) argv.push('--effort', effort)
    const smart = readJson(join(dir, 'config.json'), {})?.account_strategy !== 'sticky'
    const attempted = new Set()
    for (;;) {
      const selected = reserveAccount(dir, path, smart, session, attempted)
      if (!selected) {
        fallbackReason = attempt ? 'Claude rate/quota limit reached' : 'All Claude accounts are locked or cooling down'
        attempt ??= { failed: true, result: '[claude error] ' + fallbackReason }
        break
      }
      account = selected
      attempted.add(account.id)
      let rateLimited = false
      try {
        if (args['run-id']) {
          try {
            updateRouterJson(join(dir, 'running.json'), [], list =>
              list.map(item => item?.id === args['run-id'] ? { ...item, startingProvider: undefined, account: account.label } : item))
          } catch {}
        }
        attempt = await runAccount(account, argv, args.cd || process.cwd(), guard + '\n\n' + prompt)
        rateLimited = attempt.rateLimited
        if (attempt.unavailable) fallbackReason = 'Claude CLI unavailable'
      } catch (error) {
        if (['ENOENT', 'EACCES', 'EPERM'].includes(error.code)) fallbackReason = 'Claude CLI unavailable'
        throw error
      } finally {
        finishAttempt(path, account.id, rateLimited)
      }
      if (!rateLimited) break
    }
  } catch (error) {
    attempt = { failed: true, result: '[claude error] ' + error.message }
  }

  const { response, result, failed } = attempt
  const modelUsage = response?.modelUsage
  const count = (usageKey, modelKey) => {
    const total = response?.usage?.[usageKey]
    if (Number.isSafeInteger(total) && total >= 0) return total
    return Object.values(modelUsage ?? {}).reduce((sum, usage) => {
      const value = usage?.[modelKey]
      return Number.isSafeInteger(value) && value >= 0 ? sum + value : sum
    }, 0)
  }
  const cached = count('cache_read_input_tokens', 'cacheReadInputTokens')
  const input = count('input_tokens', 'inputTokens') + cached + count('cache_creation_input_tokens', 'cacheCreationInputTokens')
  const output = count('output_tokens', 'outputTokens')
  const ms = Date.now() - started
  try {
    mkdirSync(dir, { recursive: true })
    appendFileSync(ledger, JSON.stringify({
      ts: new Date().toISOString(), session, tier, model: 'claude:' + model, effort, task: args.task || '',
      account: account && account.id !== 'default' ? 'claude:' + account.id : 'claude-cli',
      mode, input, cached, output, reasoning: 0, modelUsage, ms, ok: !failed,
    }) + '\n')
  } catch (error) {
    console.error('claude-delegate: ledger not written (' + error.message + ')')
  }
  if (fallbackReason && !cliDisabled(dir)) {
    const code = await runCliFallback('claude', { ...args, tier, ledger, session, cd: args.cd || process.cwd() }, prompt, writeOn, fallbackReason)
    if (code !== null) {
      process.exitCode = code
      return
    }
  }
  console.log(result)
  console.log(`---\n[claude ${model} tier=${tier} mode=${mode} ok=${!failed}: input=${input} cached=${cached} output=${output} time=${Math.round(ms / 1000)}s session=${session}]`)
  process.exitCode = failed ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
