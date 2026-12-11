#!/usr/bin/env node
// codex-delegate.mjs - run one task on the Codex CLI and record its token use.
//
//   echo "<prompt>" | node codex-delegate.mjs --tier easy|medium|hard
//        [--model M] [--effort E] [--cd DIR]   (read-only, unless the user's write switch is on)
//        [--session ID] [--task LABEL] [--ledger FILE]
//        [--reserve PERCENT]   pause while the 5 hour limit has this much or less left (default 30, 0 = never)
//
// The prompt is read from stdin. stdout: Codex's final answer, then one footer line
// with the token counts. Each call appends one JSON line to the ledger.
// Needs Node 18+ and the `codex` command on PATH (npm i -g @openai/codex, signed in).
import { execFileSync, spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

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

const args = {}
for (let i = 2; i < process.argv.length; i += 2) {
  args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1] ?? ''
}
const tier = Object.hasOwn(TIERS, args.tier) ? args.tier : 'medium'
const cd = args.cd || process.cwd()
const session = args.session || 'unknown'
const ledger = args.ledger || join(homedir(), '.gemini', 'codex-router', 'ledger.jsonl')

// Read-only unless the USER switched write mode on for this session (or enabled global default)
// in Codex Router, which writes "on" to write-mode/<session>.txt or write-mode-default.txt.
// There is no CLI argument for it, so the model that calls this script cannot turn it on.
let writeOn = false
let hasSessionWriteFlag = false
if (session !== 'unknown' && /^[\w-]+$/.test(session)) {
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
const GUARD = writeOn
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
function readAccountsStore() {
  const accounts = [{ id: 'default', label: 'TK 1', codexHome: '' }]
  const seen = new Set(['default'])
  let activeId = 'default'
  try {
    const parsed = JSON.parse(readFileSync(accountsPath, 'utf8'))
    if (Array.isArray(parsed?.accounts)) {
      for (const a of parsed.accounts) {
        if (!a || typeof a !== 'object' || typeof a.id !== 'string') continue
        const id = a.id.trim()
        if (!id || !/^[\w-]+$/.test(id)) continue
        if (id === 'default') {
          if (typeof a.label === 'string' && a.label.trim()) accounts[0].label = a.label.trim()
          if (a.locked === true) accounts[0].locked = true
          continue
        }
        if (seen.has(id)) continue
        seen.add(id)
        accounts.push({
          id,
          label: (typeof a.label === 'string' && a.label.trim()) ? a.label.trim() : id,
          codexHome: (typeof a.codexHome === 'string' && a.codexHome.trim())
            ? a.codexHome.trim()
            : join(dirname(ledger), 'profiles', id),
          ...(a.locked === true ? { locked: true } : {}),
        })
      }
    }
    if (typeof parsed?.activeId === 'string' && seen.has(parsed.activeId)) activeId = parsed.activeId
  } catch {}
  return { activeId, accounts }
}

function saveActiveAccount(store, nextId) {
  if (!nextId || store.activeId === nextId) return
  store.activeId = nextId
  try {
    mkdirSync(dirname(accountsPath), { recursive: true })
    writeFileSync(accountsPath, JSON.stringify(store, null, 2) + '\n', 'utf8')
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

const sessionAccountsPath = join(dirname(ledger), 'session-accounts.json')
const sessionMaxAge = 7 * 24 * 60 * 60 * 1000

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err.code === 'EPERM'
  }
}

// Select and register under the same lock so concurrent delegates see each other's load.
// The extension's pinSessionAccount uses the same staging file and atomic rename.
function updateSessionAccounts(update, fallbackValue) {
  try {
    mkdirSync(dirname(ledger), { recursive: true })
    const lock = sessionAccountsPath + '.lock'
    const deadline = Date.now() + 2000
    for (;;) {
      try {
        writeFileSync(lock, '', { flag: 'wx' })
        break
      } catch (err) {
        if (err.code !== 'EEXIST' || Date.now() >= deadline) return fallbackValue
        if (Date.now() - (statSync(lock, { throwIfNoEntry: false })?.mtimeMs ?? Date.now()) > 60000) {
          rmSync(lock, { force: true })
        }
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
      }
    }
    try {
      let stored
      try { stored = JSON.parse(readFileSync(sessionAccountsPath, 'utf8')) } catch {}
      const now = Date.now()
      const store = {
        sessions: Object.fromEntries(Object.entries(stored?.sessions || {}).filter(([, pin]) => pin?.updatedAt > now - sessionMaxAge)),
        cooldowns: Object.fromEntries(Object.entries(stored?.cooldowns || {}).filter(([, until]) => until > now)),
        inFlight: (Array.isArray(stored?.inFlight) ? stored.inFlight : [])
          .filter(entry => entry?.startedAt > now - 15 * 60 * 1000 && isPidAlive(entry.pid)),
      }
      const result = update(store, now)
      store.sessions = Object.fromEntries(Object.entries(store.sessions)
        .sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, 50))
      writeFileSync(lock, JSON.stringify(store) + '\n', 'utf8')
      renameSync(lock, sessionAccountsPath)
      return result
    } catch (err) {
      rmSync(lock, { force: true })
      throw err
    }
  } catch {
    return fallbackValue
  }
}

const here = dirname(fileURLToPath(import.meta.url))
const beeApiPath = join(dirname(ledger), 'bee-api.json')
const runningPath = join(dirname(ledger), 'running.json')
const runId = args['run-id'] || ''

function setRunningAccount(label) {
  if (!runId || !label) return
  try {
    const list = JSON.parse(readFileSync(runningPath, 'utf8'))
    if (!Array.isArray(list)) return
    let changed = false
    const next = list.map((item) => {
      if (item && item.id === runId && item.account !== label) {
        changed = true
        return { ...item, account: label }
      }
      return item
    })
    if (changed) writeFileSync(runningPath, JSON.stringify(next), 'utf8')
  } catch {
    // non-fatal
  }
}

function readBeeFallbackConfig(writeOn, tier) {
  try {
    const parsed = JSON.parse(readFileSync(beeApiPath, 'utf8'))
    if (parsed?.mode !== 'fallback') return null
    const apiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : ''
    const routed = parsed.routing?.[writeOn ? 'write' : 'read']?.[tier]
    const firstModel = Array.isArray(parsed.models) ? parsed.models[0] : undefined
    const modelId = [routed, parsed.activeModel, firstModel]
      .find(value => typeof value === 'string' && value.trim())?.trim()
    if (!apiKey || !modelId) return null
    return { modelId }
  } catch {
    return null
  }
}

function runBeeFallback(reasonLabel) {
  const bee = readBeeFallbackConfig(writeOn, tier)
  if (!bee) return null
  const beeScript = join(here, 'bee-delegate.mjs')
  if (!existsSync(beeScript)) return null
  setRunningAccount('Beeknoee API')
  return new Promise((resolve) => {
    const beeArgv = [
      beeScript,
      '--tier', tier,
      '--session', session,
      '--task', args.task || '',
      '--cd', cd,
      '--ledger', ledger,
      '--model', bee.modelId,
    ]
    const child = spawn(process.execPath, beeArgv, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    let out = ''
    let errText = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdin.on('error', () => {})
    child.stdout.on('data', (c) => { out += c })
    child.stderr.on('data', (c) => { errText += c })
    child.stdin.end(prompt)
    child.on('error', (e) => resolve({ code: 1, out: '', errText: e.message }))
    child.on('close', (code) => {
      if (out) process.stdout.write(`[fallback -> Bee Platform API (${reasonLabel})]\n${out}`)
      if (errText) process.stderr.write(errText)
      resolve({ code: code ?? 1 })
    })
  })
}

const accountsStore = readAccountsStore()
const orderedAccounts = [
  ...accountsStore.accounts.filter((a) => a.id === accountsStore.activeId),
  ...accountsStore.accounts.filter((a) => a.id !== accountsStore.activeId),
]
const unlockedAccounts = orderedAccounts.filter((a) => !a.locked)
if (unlockedAccounts.length === 0) {
  const fb = await runBeeFallback('all Codex accounts locked')
  if (fb) process.exit(fb.code)
  console.log('[codex is paused: all Codex accounts are currently locked by the user. Nothing was sent to Codex. Unlock an account in Codex Router to resume.]')
  process.exit(0)
}
const signedInAccounts = unlockedAccounts.filter(hasAccountAuth)
const candidatePool = signedInAccounts.length > 0 ? signedInAccounts : [unlockedAccounts[0]]

// Keep a reserve of the 5 hour limit for the user's own use: when an account's 5h window
// has this many percent or less left, automatically failover to the next signed-in account.
// Only pause if EVERY signed-in account is at or below the reserve.
const reserve = args.reserve !== undefined && args.reserve !== '' && Number.isFinite(Number(args.reserve)) ? Number(args.reserve) : 30
let guardOff = false
try { guardOff = readFileSync(join(dirname(ledger), 'codex-guard.txt'), 'utf8').trim() === 'off' } catch {}
const limitsById = new Map()
let eligibleAccounts = candidatePool
if (strategy === 'smart' || (reserve > 0 && !guardOff)) {
  for (const acc of candidatePool) {
    const limits = readLocalLimitsFor(here, acc)
    const now = Date.now()
    limitsById.set(acc.id, {
      left5h: remaining(limits?.p, now),
      leftWeek: remaining(limits?.s, now) ?? 100,
      pResetsAt: limits?.p?.resetsAt || 0,
    })
  }
}
if (reserve > 0 && !guardOff) {
  let earliestReset = 0
  let bestLeft = 0
  eligibleAccounts = candidatePool.filter(acc => {
    const { left5h, pResetsAt } = limitsById.get(acc.id)
    if (left5h !== null && left5h <= reserve && (pResetsAt > Date.now() || (!pResetsAt && strategy === 'smart'))) {
      if (!earliestReset || (pResetsAt && pResetsAt < earliestReset)) {
        earliestReset = pResetsAt
        bestLeft = Math.round(left5h)
      }
      return false
    }
    return true
  })
  if (eligibleAccounts.length === 0) {
    const fb = await runBeeFallback(`Codex 5h quota <= ${reserve}%`)
    if (fb) process.exit(fb.code)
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

function smartOrder(accounts, store, now) {
  const nonCooldown = accounts.filter(acc => !(store.cooldowns[acc.id] > now))
  const pool = nonCooldown.length ? nonCooldown : accounts
  const ranked = pool.map(acc => {
    const limits = limitsById.get(acc.id)
    const left5h = limits.left5h ?? 100
    const { leftWeek, pResetsAt } = limits
    const busyPenalty = store.inFlight.filter(entry => entry.accountId === acc.id).length * 15
    const resetBonus = pResetsAt > now && pResetsAt - now < 90 * 60 * 1000 && leftWeek > 25 ? 10 : 0
    const score = Math.min(left5h, leftWeek) - busyPenalty + resetBonus
    return { acc, left5h, leftWeek, score }
  }).sort((a, b) => b.score - a.score || b.leftWeek - a.leftWeek || b.left5h - a.left5h)
  const ordered = ranked.map(item => item.acc)
  const pinned = session === 'unknown' ? -1 : ordered.findIndex(acc => acc.id === store.sessions[session]?.accountId)
  if (pinned > 0) ordered.unshift(...ordered.splice(pinned, 1))
  return ordered.concat(accounts.filter(acc => !pool.includes(acc)))
}

const isWin = process.platform === 'win32'
// On Windows `codex` is a .cmd shim, which needs a shell (cmd.exe). Inside a shell a
// quote does not stop %VAR% expansion or &|<>^ after an embedded quote, so refuse
// those characters in the values that reach the command line; spaces are quoted.
if (isWin) {
  for (const v of [model, effort, cd, sandbox]) {
    if (/["%&|<>^`]/.test(v)) {
      console.error(`codex-delegate: refusing an argument with shell metacharacters on Windows: ${v}`)
      process.exit(2)
    }
  }
}
const q = a => (isWin && /\s/.test(a) ? `"${a}"` : a)
const argv = [
  'exec', '-m', model, '-c', `model_reasoning_effort=${effort}`,
  '-s', sandbox, '-C', cd, '--skip-git-repo-check', '--json', '-',
].map(q)

const RATE_LIMIT_RE = /usage.?limit|rate.?limit|too many requests|\b429\b|limit reached|insufficient_quota|quota exceeded/i

function runOnceOnAccount(acc) {
  return new Promise((resolve) => {
    const started = Date.now()
    // On Windows, secondary CODEX_HOME profiles (or fresh installs without elevated sandbox setup)
    // default to `Windows sandbox selection: disabled`, which causes Codex CLI to reject all
    // exec_command calls ("blocked by policy") even in workspace-write mode. Use the built-in
    // unelevated Windows Restricted Token sandbox whenever setup_marker.json is absent.
    const accHome = acc?.codexHome || join(homedir(), '.codex')
    const needsWinUnelevated = isWin && !existsSync(join(accHome, '.sandbox', 'setup_marker.json'))
    const runArgv = needsWinUnelevated
      ? [...argv.slice(0, -1), '-c', 'windows.sandbox=unelevated', argv[argv.length - 1]]
      : argv
    const child = spawn('codex', runArgv, {
      shell: isWin,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: envForAccount(acc),
    })
    let carry = ''
    let err = Buffer.alloc(0)
    let input = 0, cached = 0, output = 0, reasoning = 0, reply = '', errMsg = '', failed = false

    function parseEvent(line) {
      if (!line.startsWith('{')) return
      let ev
      try { ev = JSON.parse(line) } catch { return }
      if (ev.type === 'turn.completed' && ev.usage) {
        input += ev.usage.input_tokens ?? 0
        cached += ev.usage.cached_input_tokens ?? 0
        output += ev.usage.output_tokens ?? 0
        reasoning += ev.usage.reasoning_output_tokens ?? 0
      } else if (ev.type === 'item.completed' && ev.item?.type === 'agent_message' && ev.item.text) {
        reply = ev.item.text
      } else if (ev.type === 'turn.failed' || ev.type === 'error') {
        failed = true
        errMsg = ev.error?.message || ev.message || errMsg
      }
    }

    child.stdout.setEncoding('utf8')
    child.stdin.on('error', () => {})
    child.stdout.on('data', chunk => {
      const lines = (carry + chunk).split('\n')
      carry = lines.pop()
      for (const line of lines) parseEvent(line)
    })
    child.stderr.on('data', chunk => {
      err = Buffer.concat([err, chunk]).subarray(-64 * 1024)
    })
    child.on('error', e => {
      resolve({ spawnErr: e.message, acc, ms: Date.now() - started, input, cached, output, reasoning, reply, errMsg, errText: '', failed: true })
    })
    child.stdin.end(GUARD + prompt)

    child.on('close', code => {
      parseEvent(carry)
      failed ||= code !== 0
      const errText = err.toString('utf8').trim()
      resolve({ acc, ms: Date.now() - started, input, cached, output, reasoning, reply, errMsg, errText, failed })
    })
  })
}

let finalResult = null
for (let idx = 0; idx < eligibleAccounts.length; idx += 1) {
  const acc = updateSessionAccounts((store, now) => {
    if (idx === 0 && strategy === 'smart') eligibleAccounts = smartOrder(eligibleAccounts, store, now)
    const selected = eligibleAccounts[idx]
    if (strategy === 'smart' && session !== 'unknown') {
      delete store.sessions[session]
      store.sessions = { [session]: { accountId: selected.id, updatedAt: now }, ...store.sessions }
    }
    store.inFlight.push({ pid: process.pid, accountId: selected.id, session, startedAt: now })
    return selected
  }, eligibleAccounts[idx])
  if (strategy === 'sticky' || session === 'unknown') saveActiveAccount(accountsStore, acc.id)
  const accIdx = accountsStore.accounts.findIndex((a) => a.id === acc.id)
  setRunningAccount(accIdx >= 0 ? `#${accIdx + 1}` : (acc.label || acc.id))
  let res
  let rateLimited = false
  try {
    res = await runOnceOnAccount(acc)
    rateLimited = res.failed && RATE_LIMIT_RE.test(`${res.errMsg || ''}\n${res.errText || ''}`)
  } finally {
    updateSessionAccounts((store, now) => {
      store.inFlight = store.inFlight.filter(entry => entry.pid !== process.pid)
      if (rateLimited) store.cooldowns = { ...store.cooldowns, [acc.id]: now + 5 * 60 * 1000 }
    })
  }
  if (res.spawnErr) {
    const fb = await runBeeFallback('Codex CLI unavailable')
    if (fb) process.exit(fb.code)
    console.error(`codex-delegate: cannot start codex (${res.spawnErr}). Install it and sign in first.`)
    process.exit(127)
  }
  finalResult = res
  if (!res.failed) break
  // Failover automatically to the next eligible account if this account hit a rate/quota limit
  if (rateLimited) {
    if (idx + 1 < eligibleAccounts.length) continue
    const fb = await runBeeFallback('Codex rate/quota limit reached')
    if (fb) process.exit(fb.code)
  }
  break
}

const { acc, ms, input, cached, output, reasoning, reply, errMsg, errText, failed } = finalResult
try {
  mkdirSync(dirname(ledger), { recursive: true })
  appendFileSync(ledger, JSON.stringify({
    ts: new Date().toISOString(), session, tier, model, effort, task: args.task || '',
    account: acc.id,
    input, cached, output, reasoning, ms, ok: !failed, mode,
  }) + '\n')
} catch (e) {
  console.error(`codex-delegate: ledger not written (${e.message})`)
}
const fresh = Math.max(0, input - cached) + output
if (reply) console.log(reply)
else if (failed) console.log('[codex error] ' + errMsg + '\n' + errText.split('\n').slice(-10).join('\n'))
console.log(`---\n[codex ${model} effort=${effort} tier=${tier} mode=${mode} account=${acc.label} ok=${!failed}: input=${input} cached=${cached} output=${output} fresh=${fresh} time=${Math.round(ms / 1000)}s session=${session}]`)
if (writeOn) console.log('[write mode: Codex may have changed files. Run git diff (or compare) and review every change before reporting it as done.]')
process.exitCode = failed ? 1 : 0
