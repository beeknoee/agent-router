#!/usr/bin/env node
// codex-delegate.mjs - run a Codex task or a managed MCP CLI attempt and record its token use.
//
//   echo "<prompt>" | node codex-delegate.mjs --tier easy|medium|hard
//        [--model M] [--effort E] [--cd DIR]   (read-only, unless the user's write switch is on)
//        [--session ID] [--task LABEL] [--ledger FILE]
//        [--reserve PERCENT]   pause while the 5 hour limit has this much or less left (default 30, 0 = never)
//
// The prompt is read from stdin. stdout: Codex's final answer, then one footer line
// with the token counts. Each call appends one JSON line to the ledger.
// Needs Node 18+ and the `codex` command on PATH (npm i -g @openai/codex, signed in).
import { execFile, execFileSync, spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { orderTimestamp, readClaudeAccountsStore, routingSession, runCliFallback, sessionState, smartCandidates, updateRouterJson } from './claude-delegate.mjs'
import { aboveClaudeReserve, classifyFailure, RETRYABLE, UNAVAILABLE } from './mcp-server.mjs'
import { createAccountTracker, healthyAccounts } from './codex-limits.mjs'

const trackAccountExit = createAccountTracker(updateRouterJson)

// Probe secondary profiles without sending the task to a signed-out CLI.
async function signedInIds(provider, accounts) {
  const ids = new Set()
  const claude = provider === 'claude'
  await Promise.all(accounts.map(account => new Promise(resolve => {
    const env = { ...process.env }
    if (account.configDir) env.CLAUDE_CONFIG_DIR = account.configDir
    if (account.codexHome) env.CODEX_HOME = account.codexHome
    execFile(provider, [claude ? 'auth' : 'login', 'status'], {
      env, shell: process.platform === 'win32', timeout: 6000, windowsHide: true,
    }, (error, stdout, stderr) => {
      try {
        if (!error && (claude ? JSON.parse(stdout).loggedIn === true : /^(?:logged|signed) in/im.test(stdout + '\n' + stderr))) ids.add(account.id)
      } catch {}
      resolve()
    })
  })))
  return ids
}

function recordOutcome(state, now, accountId, retry, session) {
  state.inFlight = state.inFlight.filter(entry => entry.pid !== process.pid)
  if (retry) state.cooldowns = { ...state.cooldowns, [accountId]: now + retry.cooldownMs }
  if (session) {
    const previous = Object.entries(state.sessions).filter(([id]) => id !== session).slice(0, 49)
    state.sessions = { [session]: { accountId, updatedAt: now }, ...Object.fromEntries(previous) }
  }
}

const TIERS = {
  easy: { model: 'gpt-6.1-terra', effort: 'low' },
  medium: { model: 'gpt-6.2-sol', effort: 'medium' },
  hard: { model: 'gpt-6.2-astra', effort: 'high' },
}

// When write mode is enabled, prefer stronger coding models (especially Astra high, then SOL high)
// instead of Terra unless the user explicitly configured a custom --model.
const WRITE_TIERS = {
  easy: { model: 'gpt-6.2-sol', effort: 'high' },
  medium: { model: 'gpt-6.2-astra', effort: 'high' },
  hard: { model: 'gpt-6.2-astra', effort: 'high' },
}

const startMs = Date.now()
const args = {}
for (let i = 2; i < process.argv.length; i++) {
  const key = process.argv[i].replace(/^--/, '')
  args[key] = key === 'no-cross-fallback' ? true : process.argv[++i] ?? ''
}
const claude = args['mcp-route'] && args.provider === 'claude'
const provider = claude ? 'claude' : 'codex'
const tier = Object.hasOwn(TIERS, args.tier) ? args.tier : 'medium'
const cd = args.cd || process.cwd()
const session = args.session || 'unknown'
const sessionId = routingSession(session)
const ledger = args.ledger || join(homedir(), '.gemini', 'codex-router', 'ledger.jsonl')

// Read-only unless the USER switched write mode on for this session (or enabled global default)
// in Codex Router, which writes "on" to write-mode/<session>.txt or write-mode-default.txt.
// There is no CLI argument for it, so the model that calls this script cannot turn it on.
let writeOn = false
let hasSessionWriteFlag = false
if (sessionId) {
  try {
    writeOn = readFileSync(join(dirname(ledger), 'write-mode', `${session}.txt`), 'utf8').trim() === 'on'
    hasSessionWriteFlag = true
  } catch {}
}
if (!hasSessionWriteFlag) {
  try {
    writeOn = readFileSync(join(dirname(ledger), 'write-mode-default.txt'), 'utf8').trim() === 'on'
  } catch {}
}
const tierDefaults = writeOn ? WRITE_TIERS[tier] : TIERS[tier]
function readConfig(dir) {
  try {
    return JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8')) || {}
  } catch {}
  return {}
}
const routerDir = join(homedir(), '.gemini', 'codex-router')
const ledgerConfig = readConfig(dirname(ledger))
const strategy = ledgerConfig.account_strategy === 'sticky' ? 'sticky' : 'smart'
const config = dirname(ledger) === routerDir ? ledgerConfig : readConfig(routerDir)
const target = config.routing?.[writeOn ? 'write' : 'read']?.[tier]
function configured(field) {
  for (const value of [target?.[field], config[`${tier}_${field}`]]) {
    if (typeof value === 'string' && value.trim() && !/["%&|<>^`\r\n\0]/.test(value)) return value.trim()
  }
  return tierDefaults[field]
}
const model = args.model || configured('model')
const effort = args.effort || configured('effort')
const sandbox = writeOn ? 'workspace-write' : 'read-only'
const mode = writeOn ? 'write' : 'read-only'
const GUARD = claude ? (writeOn
  ? 'Edit only task-related files inside the working folder. Do not delete files, install packages, or run git commit, push, or reset. List changed files in your reply.\n\n'
  : 'Work read-only. Do not create, edit, move, or delete files or run commands that change state. Show proposed edits in your reply as text.\n\n')
  : writeOn
  ? 'You may edit files inside the working folder, and only there. Keep changes small and focused on the task. ' +
    'Do not delete files, do not touch files unrelated to the task, do not run git commit, git push or git reset, and do not install packages. ' +
    'End your reply with the list of files you changed and one line on each change.\n\n'
  : 'You are running read-only. Do not create, edit, move or delete any file and do not run commands that change anything. ' +
    'If a change is needed, show it in your reply as a patch or code block for someone else to apply.\n\n'

let prompt = ''
process.stdin.setEncoding('utf8') // decode across chunk edges, not per buffer
for await (const chunk of process.stdin) prompt += chunk
if (!prompt.trim()) {
  console.error('codex-delegate: empty prompt on stdin')
  process.exit(2)
}

// The user can switch Codex off for every session (the card's first switch writes "disabled"
// to codex-off.txt next to the ledger). Then nothing is sent and the caller is told to go on alone.
let disabled = false
try { disabled = readFileSync(join(dirname(ledger), 'codex-off.txt'), 'utf8').trim() === 'disabled' } catch {}
if (disabled) {
  console.log('[codex is switched off by the user: nothing was sent to Codex. Do this task yourself and do not call codex_delegate again in this conversation unless the user turns Codex back on.]')
  process.exit(0)
}

// Multi-account CODEX_HOME support with automatic quota failover.
const accountsPath = join(dirname(ledger), 'accounts.json')
// Accounts keep the order of the file, which is the user's drag order.
function readAccountsStore() {
  const accounts = []
  const seen = new Set()
  let parsed
  try { parsed = JSON.parse(readFileSync(accountsPath, 'utf8')) } catch {}
  // Only a missing list implies the default account. A saved list is used as is, even when empty.
  for (const a of Array.isArray(parsed?.accounts) ? parsed.accounts : [{ id: 'default' }]) {
    if (!a || typeof a !== 'object' || typeof a.id !== 'string') continue
    const id = a.id.trim()
    if (!id || !/^[\w-]+$/.test(id) || seen.has(id)) continue
    seen.add(id)
    const isDefault = id === 'default'
    accounts.push({
      id,
      label: (typeof a.label === 'string' && a.label.trim()) ? a.label.trim() : isDefault ? 'TK 1' : id,
      codexHome: isDefault ? '' : (typeof a.codexHome === 'string' && a.codexHome.trim())
        ? a.codexHome.trim()
        : join(dirname(ledger), 'profiles', id),
      ...(a.locked === true ? { locked: true } : {}),
    })
  }
  const active = accounts.find(a => a.id === parsed?.activeId) ?? accounts.find(a => !a.locked) ?? accounts[0]
  return { activeId: active?.id ?? '', orderUpdatedAt: orderTimestamp(parsed), accounts }
}

// Change only activeId in the stored file. The accounts carry fields this script does not read.
function saveActiveAccount(nextId) {
  const { activeId, accounts } = readAccountsStore()
  if (activeId === nextId || !accounts.some(a => a.id === nextId)) return
  try {
    updateRouterJson(accountsPath, {}, stored => ({ ...stored, activeId: nextId }))
  } catch {}
}

function envForAccount(acc) {
  return acc?.codexHome ? { ...process.env, CODEX_HOME: acc.codexHome } : process.env
}

function hasAccountAuth(acc) {
  const base = acc?.codexHome || join(homedir(), '.codex')
  return existsSync(join(base, 'auth.json'))
}

function readLocalLimitsFor(here, acc) {
  try {
    return JSON.parse(
      execFileSync(process.execPath, [join(here, 'codex-limits.mjs'), '--local'], {
        encoding: 'utf8',
        timeout: 15000,
        env: envForAccount(acc),
      }),
    )
  } catch {
    return null
  }
}

// Ask the Codex server for current limits. Returns null when it gave no usable 5 hour window.
function readLiveLimitsFor(acc) {
  return new Promise(resolve => {
    execFile(process.execPath, [join(here, 'codex-limits.mjs')], {
      encoding: 'utf8', timeout: 15000, windowsHide: true, env: envForAccount(acc),
    }, (error, stdout) => {
      try {
        const limits = JSON.parse(stdout)
        resolve(!error && limits.live === true && Number.isFinite(limits.p?.used) ? limits : null)
      } catch {
        resolve(null)
      }
    })
  })
}

const sessionAccountsPath = join(dirname(ledger), claude ? 'claude-session-accounts.json' : 'session-accounts.json')

// Select and reserve under the same lock used by both CLI account stores.
function updateSessionAccounts(update) {
  try {
    let result
    updateRouterJson(sessionAccountsPath, {}, stored => {
      const now = Date.now()
      const store = sessionState(stored, now)
      result = update(store, now)
      return store
    })
    return result
  } catch {
    // A busy or invalid state file cannot safely grant a reservation.
  }
}

const here = dirname(fileURLToPath(import.meta.url))
const runningPath = join(dirname(ledger), 'running.json')
const runId = args['run-id'] || ''

function setRunningAccount(label) {
  if (!runId || !label) return
  try {
    updateRouterJson(runningPath, [], list =>
      list.map(item => item?.id === runId ? { ...item, startingProvider: undefined, account: label } : item))
  } catch {
    // non-fatal
  }
}

function runFallback(reason) {
  if (args['mcp-route']) return null
  return runCliFallback('codex', { ...args, tier, session, cd, ledger }, prompt, writeOn, reason)
}

const readProviderAccounts = () => claude ? readClaudeAccountsStore(dirname(ledger)) : readAccountsStore()
const accountsStore = readProviderAccounts()
const unlockedAccounts = accountsStore.accounts.filter((a) => !a.locked)
if (unlockedAccounts.length === 0) {
  const noAccounts = accountsStore.accounts.length === 0
  // As the second route, a provider without accounts must not hide the first provider's reply.
  if (claude || (noAccounts && args['mcp-route'] === 'secondary')) {
    console.error(`${claude ? 'Claude' : 'Codex'} CLI unavailable: ${noAccounts ? 'no accounts' : 'all accounts locked'}.`)
    process.exit(UNAVAILABLE)
  }
  const fb = await runFallback(noAccounts ? 'no Codex accounts' : 'all Codex accounts locked')
  if (fb !== null) process.exit(fb)
  console.log(noAccounts
    ? '[codex is paused: there are no Codex accounts. Nothing was sent to Codex. Add an account in Codex Router to resume.]'
    : '[codex is paused: all Codex accounts are currently locked by the user. Nothing was sent to Codex. Unlock an account in Codex Router to resume.]')
  process.exit(0)
}
const signedIn = args['mcp-route'] === 'secondary' ? await signedInIds(provider, unlockedAccounts) : null
const signedInAccounts = unlockedAccounts.filter(acc => signedIn ? signedIn.has(acc.id) : claude || hasAccountAuth(acc))
if (signedIn && !signedInAccounts.length) {
  console.error(provider + ' CLI unavailable: no signed-in account.')
  process.exit(UNAVAILABLE)
}
const candidatePool = signedInAccounts.length > 0 ? signedInAccounts : [unlockedAccounts[0]]

// Keep a reserve of the 5 hour limit for the user's own use: when an account's 5h window
// has this many percent or less left, automatically failover to the next signed-in account.
// Only pause if EVERY signed-in account is at or below the reserve.
const configuredReserve = args.reserve ?? ledgerConfig.reserve_percent
const reserve = configuredReserve != null && configuredReserve !== '' && Number.isFinite(Number(configuredReserve)) ? Number(configuredReserve) : 30
let guardOff = false
try { guardOff = readFileSync(join(dirname(ledger), 'codex-guard.txt'), 'utf8').trim() === 'off' } catch {}
const limitsById = new Map()
let eligibleAccounts = candidatePool
function storeLimits(acc, limits) {
  const now = Date.now()
  limitsById.set(acc.id, {
    left5h: remaining(limits?.p, now),
    leftWeek: remaining(limits?.s, now),
    pResetsAt: limits?.p?.resetsAt || 0,
  })
}
if (!claude && (strategy === 'smart' || (reserve > 0 && !guardOff))) {
  for (const acc of candidatePool) storeLimits(acc, readLocalLimitsFor(here, acc))
}
if (!claude && reserve > 0 && !guardOff) {
  const aboveReserve = acc => {
    const { left5h, pResetsAt } = limitsById.get(acc.id)
    return left5h === null || left5h > reserve || (pResetsAt > 0 && pResetsAt <= Date.now())
  }
  eligibleAccounts = candidatePool.filter(aboveReserve)
  if (eligibleAccounts.length === 0) {
    // Session logs keep the old usage after the user redeems a reset credit, so confirm with live limits.
    await Promise.all(candidatePool.map(async acc => {
      const live = await readLiveLimitsFor(acc)
      if (live) storeLimits(acc, live)
    }))
    eligibleAccounts = candidatePool.filter(aboveReserve)
  }
  if (eligibleAccounts.length === 0) {
    let earliestReset = 0
    let bestLeft = 0
    for (const acc of candidatePool) {
      const { left5h, pResetsAt } = limitsById.get(acc.id)
      if (!earliestReset || (pResetsAt && pResetsAt < earliestReset)) {
        earliestReset = pResetsAt
        bestLeft = Math.round(left5h)
      }
    }
    const fb = await runFallback(`Codex 5h quota <= ${reserve}%`)
    if (fb !== null) process.exit(fb)
    const m = Math.max(1, Math.round((earliestReset - Date.now()) / 60000))
    const accMsg = candidatePool.length > 1 ? `all ${candidatePool.length} Codex accounts have` : 'its 5-hour limit has'
    const resume = earliestReset ? `It starts again in about ${Math.floor(m / 60)}h ${m % 60}m.` : 'The reset time is unknown.'
    console.log(`[codex is paused: ${accMsg} ${bestLeft}% left, at or below the ${reserve}% the user keeps for themselves. Nothing was sent to Codex. ${resume} Do this task yourself and do not call codex_delegate again until then.]`)
    process.exit(0)
  }
}

function remaining(window, now) {
  if (!Number.isFinite(window?.used)) return null
  if (window.resetsAt && window.resetsAt <= now) return 100
  return Math.max(0, Math.min(100, 100 - window.used))
}

function selectAccount(store, now, triedAccountIds) {
  if (triedAccountIds.size && now - startMs >= 110_000) return
  const { activeId, orderUpdatedAt, accounts } = readProviderAccounts()
  const unlocked = new Set(accounts.filter(a => !a.locked).map(a => a.id))
  let limits
  if (claude) {
    try { limits = JSON.parse(readFileSync(join(dirname(ledger), 'claude-limits-cache.json'), 'utf8')) } catch {}
  }
  const pool = eligibleAccounts.filter(a => unlocked.has(a.id) && !triedAccountIds.has(a.id) &&
    !Object.hasOwn(store.cooldowns, a.id) && (!claude || aboveClaudeReserve(limits?.[a.configDir || 'default']?.limits, guardOff ? 0 : reserve, now)))
  const healthyPool = healthyAccounts(pool, provider, now)
  if (strategy === 'sticky') return healthyPool.find(a => a.id === activeId) ?? healthyPool[0]
  const { candidates, pinned } = smartCandidates(healthyPool, store, sessionId, now, orderUpdatedAt)
  if (pinned) return pinned
  const orderMap = new Map(accounts.map((a, idx) => [a.id, idx]))
  const ranked = candidates.map(({ acc, inFlightCount, recentPins }) => {
    const limits = limitsById.get(acc.id)
    const left5h = limits?.left5h ?? 50
    const leftWeek = limits?.leftWeek ?? 50
    const baseQuota = Math.min(left5h, leftWeek)
    const pResetsAt = limits?.pResetsAt
    const resetBonus = pResetsAt > now && pResetsAt - now < 90 * 60 * 1000 && leftWeek > 25 ? 10 : 0
    const score = baseQuota + resetBonus - recentPins * 12
    const orderIdx = orderMap.get(acc.id) ?? 999
    return { acc, inFlightCount, orderIdx, baseQuota, score }
  }).sort((a, b) => a.inFlightCount - b.inFlightCount || a.orderIdx - b.orderIdx || b.score - a.score || b.baseQuota - a.baseQuota)
  return ranked[0]?.acc
}

const isWin = process.platform === 'win32'
// On Windows `codex` is a .cmd shim, which needs a shell (cmd.exe). Inside a shell a
// quote does not stop %VAR% expansion or &|<>^ after an embedded quote, so refuse
// those characters in the values that reach the command line; spaces are quoted.
if (isWin) {
  for (const v of [model, effort, cd, sandbox]) {
    if (/["%&|<>^`!\r\n\0]/.test(v)) {
      console.error(`codex-delegate: refusing an argument with shell metacharacters on Windows: ${v}`)
      process.exit(2)
    }
  }
}
const q = a => (isWin && /[\s()]/.test(a) ? `"${a}"` : a)
const argv = claude ? [
  '-p', '--output-format', 'json', '--no-session-persistence', '--model', q(model),
  '--permission-mode', writeOn ? 'acceptEdits' : 'plan',
  '--allowedTools', writeOn ? 'Read,Grep,Glob,LS,Edit,Write,MultiEdit' : 'Read,Grep,Glob,LS',
  '--effort', q(effort),
] : [
  'exec', '-m', model, '-c', `model_reasoning_effort=${effort}`,
  '-s', sandbox, '-C', cd, '--skip-git-repo-check', '--json', '-',
].map(q)

function runOnceOnAccount(acc) {
  return new Promise((resolve) => {
    const started = Date.now()
    // On Windows, secondary CODEX_HOME profiles (or fresh installs without elevated sandbox setup)
    // default to `Windows sandbox selection: disabled`, which causes Codex CLI to reject all
    // exec_command calls ("blocked by policy") even in workspace-write mode. Use the built-in
    // unelevated Windows Restricted Token sandbox whenever setup_marker.json is absent.
    const accHome = acc?.codexHome || join(homedir(), '.codex')
    const needsWinUnelevated = !claude && isWin && (Boolean(acc?.codexHome) || !existsSync(join(accHome, '.sandbox', 'setup_marker.json')))
    const runArgv = !claude
      ? [
          ...argv.slice(0, -1),
          '-c', 'approval_policy=never',
          ...(needsWinUnelevated ? ['-c', 'windows.sandbox=unelevated'] : []),
          argv[argv.length - 1],
        ]
      : argv
    const child = spawn(provider, runArgv, {
      cwd: claude ? cd : undefined, windowsHide: true,
      shell: isWin,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: acc.configDir ? { ...process.env, CLAUDE_CONFIG_DIR: acc.configDir } : envForAccount(acc),
    })
    let carry = ''
    let err = Buffer.alloc(0)
    let input = 0, cached = 0, output = 0, reasoning = 0, reply = '', errMsg = '', failed = false

    function parseEvent(line) {
      if (!line.startsWith('{')) {
        if (line.trim()) err = Buffer.concat([err, Buffer.from(line + '\n')]).subarray(-64 * 1024)
        return
      }
      let ev
      try { ev = JSON.parse(line) } catch { return }
      if (ev.type === 'turn.completed') {
        // The CLI can recover from a streaming error before the turn completes.
        failed = false
        errMsg = ''
        if (!ev.usage) return
        input += ev.usage.input_tokens ?? 0
        cached += ev.usage.cached_input_tokens ?? 0
        output += ev.usage.output_tokens ?? 0
        reasoning += ev.usage.reasoning_output_tokens ?? 0
      } else if (ev.type === 'item.completed' && ev.item?.type === 'agent_message' && ev.item.text) {
        reply = ev.item.text
      } else if (ev.type === 'turn.failed' || ev.type === 'error') {
        failed = true
        errMsg = ev.error?.message || ev.message || errMsg
        err = Buffer.concat([err, Buffer.from('\n' + line + '\n')]).subarray(-64 * 1024)
      }
    }

    child.stdout.setEncoding('utf8')
    child.stdin.on('error', () => {})
    child.stdout.on('data', chunk => {
      if (claude) { carry += chunk; return }
      const lines = (carry + chunk).split('\n')
      carry = lines.pop()
      for (const line of lines) parseEvent(line)
    })
    child.stderr.on('data', chunk => {
      err = Buffer.concat([err, chunk]).subarray(-64 * 1024)
    })
    child.on('error', e => {
      resolve({ spawnErr: e.message, code: e.code, acc, ms: Date.now() - started, input, cached, output, reasoning, reply, errMsg, errText: '', failed: true })
    })
    child.stdin.end(GUARD + prompt)

    child.on('close', (code, signal) => {
      let modelUsage
      if (claude) {
        let response
        try { response = JSON.parse(carry) } catch {}
        reply = typeof response?.result === 'string' ? response.result : ''
        failed = code !== 0 || response?.is_error === true || !reply.trim()
        if (failed) errMsg = [reply, response?.message, response?.status, response?.status_code,
          JSON.stringify(response?.error), JSON.stringify(response?.errors), response ? '' : carry].filter(Boolean).join('\n')
        modelUsage = response?.modelUsage
        const count = (key, modelKey) => {
          const total = response?.usage?.[key]
          if (Number.isSafeInteger(total) && total >= 0) return total
          return Object.values(modelUsage ?? {}).reduce((sum, usage) => {
            const value = usage?.[modelKey]
            return Number.isSafeInteger(value) && value >= 0 ? sum + value : sum
          }, 0)
        }
        cached = count('cache_read_input_tokens', 'cacheReadInputTokens')
        input = count('input_tokens', 'inputTokens') + cached + count('cache_creation_input_tokens', 'cacheCreationInputTokens')
        output = count('output_tokens', 'outputTokens')
      } else parseEvent(carry)
      failed ||= code !== 0
      const errText = err.toString('utf8').trim()
      if (isWin && failed && !signal && (code === 9009 || /'(?:codex|claude)' is not recognized/i.test(errText))) {
        resolve({ spawnErr: errText || 'command not found', code: 'ENOENT', failed: true })
        return
      }
      resolve({ acc, code, signal, modelUsage, ms: Date.now() - started, input, cached, output, reasoning, reply, errMsg, errText, failed })
    })
  })
}

const triedAccountIds = new Set()
const failoverSteps = []
let finalResult, retry
while (triedAccountIds.size < 3) {
  const acc = updateSessionAccounts((store, now) => {
    const selected = selectAccount(store, now, triedAccountIds)
    if (selected) store.inFlight.push({ pid: process.pid, accountId: selected.id, session: sessionId, startedAt: now })
    return selected
  })
  if (!acc) break
  if (finalResult) failoverSteps.push(`${finalResult.acc.label}->${acc.label}`)
  triedAccountIds.add(acc.id)
  let res
  retry = null
  try {
    const accIdx = accountsStore.accounts.findIndex(a => a.id === acc.id)
    setRunningAccount(claude ? acc.label : `#${accIdx + 1}`)
    res = await runOnceOnAccount(acc)
    const combinedOutput = [res.spawnErr, res.errMsg, res.errText].join('\n')
    if (!res.spawnErr) trackAccountExit(provider + ':' + acc.id, res.code, res.signal, combinedOutput)
    if (claude && !res.spawnErr) {
      try {
        updateRouterJson(join(dirname(ledger), 'claude-limits-cache.json'), {}, (cache) => {
          const key = acc.configDir || 'default'
          if (cache?.[key] && !cache[key].rateLimited) cache[key] = { ...cache[key], nextFetchAfter: 0 }
          return cache || {}
        })
      } catch {}
    }
    // Shells may return exit codes for invalid arguments, SIGINT or SIGTERM.
    if (res.failed && !res.signal && ![2, 130, 143, 0xc000013a].includes(res.code)) {
      retry = classifyFailure(combinedOutput, res.code, res.signal)
    }
  } finally {
    updateSessionAccounts((store, now) => recordOutcome(store, now, acc.id, retry, res && !res.failed && sessionId))
  }
  if (res.spawnErr && !retry) {
    if (['ENOENT', 'EACCES', 'EPERM'].includes(res.code) && existsSync(cd)) {
      const fb = await runFallback('Codex CLI unavailable')
      if (fb !== null) process.exit(fb)
      console.error(`Cannot start ${claude ? 'Claude' : 'Codex'} CLI (${res.spawnErr}). Install it and sign in first.`)
      process.exit(args['mcp-route'] ? UNAVAILABLE : 127)
    }
    console.error(res.spawnErr)
    process.exit(1)
  }
  finalResult = res
  if (!retry) break
}

if (!finalResult || retry) {
  const reason = provider + (retry ? ' CLI failed: ' + retry.reason : ' CLI unavailable: no accounts above reserve and ready')
  const fb = await runFallback(reason)
  if (fb !== null) process.exit(fb)
  if (!finalResult) {
    console.error(reason)
    process.exit(UNAVAILABLE)
  }
}

const { acc, ms, input, cached, output, reasoning, reply, errMsg, errText, failed } = finalResult
if (!claude && !failed && (strategy === 'sticky' || session === 'unknown')) saveActiveAccount(acc.id)
try {
  mkdirSync(dirname(ledger), { recursive: true })
  appendFileSync(ledger, JSON.stringify({
    ts: new Date().toISOString(), session, tier, model: claude ? 'claude:' + model : model, effort, task: args.task || '',
    modelUsage: finalResult.modelUsage,
    account: claude ? (acc.id === 'default' ? 'claude-cli' : 'claude:' + acc.id) : acc.id,
    input, cached, output, reasoning, ms, ok: !failed, mode,
  }) + '\n')
} catch (e) {
  console.error(`codex-delegate: ledger not written (${e.message})`)
}
const fresh = Math.max(0, input - cached) + output
const failover = !failed && failoverSteps.length ? ` failover=${failoverSteps.join(',')}` : ''
if (failed) {
  const detail = errMsg || finalResult.spawnErr || errText.split('\n').slice(-10).join('\n') || finalResult.signal || 'No result'
  const reason = retry && !detail.includes(retry.reason) ? retry.reason + ': ' : ''
  console.log(`[${provider} error] ${reason}${detail}`)
} else if (reply) console.log(reply)
console.log(`---\n[${provider} ${model} effort=${effort} tier=${tier} mode=${mode} account=${acc.label} ok=${!failed}: input=${input} cached=${cached} output=${output} fresh=${fresh} time=${Math.round(ms / 1000)}s session=${session}${failover}]`)
if (writeOn && !claude) console.log('[write mode: Codex may have changed files. Run git diff (or compare) and review every change before reporting it as done.]')
process.exitCode = args['mcp-route'] && retry ? RETRYABLE : failed ? 1 : 0
