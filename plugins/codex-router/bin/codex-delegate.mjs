#!/usr/bin/env node
// codex-delegate.mjs - run one task on the Codex CLI and record its token use.
//
//   echo "<prompt>" | node codex-delegate.mjs --tier easy|medium|hard
//        [--model M] [--effort E] [--cd DIR]   (read-only, unless the user's write switch is on)
//        [--session ID] [--task LABEL] [--ledger FILE]
//        [--reserve PERCENT]   pause while the 5 hour limit has this much or less left (default 20, 0 = never)
//
// The prompt is read from stdin. stdout: Codex's final answer, then one footer line
// with the token counts. Each call appends one JSON line to the ledger.
// Needs Node 18+ and the `codex` command on PATH (npm i -g @openai/codex, signed in).
import { execFileSync, spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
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
const tier = TIERS[args.tier] ? args.tier : 'medium'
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
const model = args.model || tierDefaults.model
const effort = args.effort || tierDefaults.effort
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

const here = dirname(fileURLToPath(import.meta.url))
const beeApiPath = join(dirname(ledger), 'bee-api.json')

function readBeeFallbackConfig() {
  try {
    const parsed = JSON.parse(readFileSync(beeApiPath, 'utf8'))
    if (parsed?.mode !== 'fallback') return null
    const apiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : ''
    const modelId = (typeof parsed.activeModel === 'string' && parsed.activeModel.trim())
      ? parsed.activeModel.trim()
      : (Array.isArray(parsed.models) && typeof parsed.models[0] === 'string' ? parsed.models[0].trim() : '')
    if (!apiKey || !modelId) return null
    return { modelId }
  } catch {
    return null
  }
}

function runBeeFallback(reasonLabel) {
  const bee = readBeeFallbackConfig()
  if (!bee) return null
  const beeScript = join(here, 'bee-delegate.mjs')
  if (!existsSync(beeScript)) return null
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
const reserve = args.reserve !== undefined && args.reserve !== '' && Number.isFinite(Number(args.reserve)) ? Number(args.reserve) : 20
let guardOff = false
try { guardOff = readFileSync(join(dirname(ledger), 'codex-guard.txt'), 'utf8').trim() === 'off' } catch {}
let eligibleAccounts = candidatePool
if (reserve > 0 && !guardOff) {
  const eligible = []
  let earliestReset = 0
  let bestLeft = 0
  for (const acc of candidatePool) {
    const lim = readLocalLimitsFor(here, acc)
    const w = lim?.p
    if (w && w.resetsAt > Date.now() && 100 - w.used <= reserve) {
      const left = Math.max(0, Math.round(100 - w.used))
      if (!earliestReset || w.resetsAt < earliestReset) {
        earliestReset = w.resetsAt
        bestLeft = left
      }
      continue
    }
    eligible.push(acc)
  }
  if (eligible.length === 0 && earliestReset > 0) {
    const fb = await runBeeFallback(`Codex 5h quota <= ${reserve}%`)
    if (fb) process.exit(fb.code)
    const m = Math.max(1, Math.round((earliestReset - Date.now()) / 60000))
    const accMsg = candidatePool.length > 1 ? `all ${candidatePool.length} Codex accounts have` : 'its 5-hour limit has'
    console.log(`[codex is paused: ${accMsg} ${bestLeft}% left, at or below the ${reserve}% the user keeps for themselves. Nothing was sent to Codex. It starts again in about ${Math.floor(m / 60)}h ${m % 60}m. Do this task yourself and do not call codex_delegate again until then.]`)
    process.exit(0)
  }
  if (eligible.length > 0) eligibleAccounts = eligible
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
  const acc = eligibleAccounts[idx]
  saveActiveAccount(accountsStore, acc.id)
  const res = await runOnceOnAccount(acc)
  if (res.spawnErr) {
    const fb = await runBeeFallback('Codex CLI unavailable')
    if (fb) process.exit(fb.code)
    console.error(`codex-delegate: cannot start codex (${res.spawnErr}). Install it and sign in first.`)
    process.exit(127)
  }
  finalResult = res
  const combinedErr = `${res.errMsg || ''}\n${res.errText || ''}`
  if (!res.failed) break
  // Failover automatically to the next eligible account if this account hit a rate/quota limit
  if (idx + 1 < eligibleAccounts.length && RATE_LIMIT_RE.test(combinedErr)) {
    continue
  }
  if (RATE_LIMIT_RE.test(combinedErr)) {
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
