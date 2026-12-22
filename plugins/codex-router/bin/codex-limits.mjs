#!/usr/bin/env node
// codex-limits.mjs - prints one JSON line with Codex usage limits and banked reset credits:
//   {"at":<ms>,"plan":"team","p":{"used":41,"minutes":300,"resetsAt":<ms>},"s":{"used":11,"minutes":10080,"resetsAt":<ms>},"resetCredits":{"availableCount":0,"nextExpiresAt":0}}
// Queries `codex app-server --stdio` (`account/rateLimits/read`) for live limits + reset credit count,
// and falls back to reading ~/.codex/sessions/*.jsonl when offline or when --local is passed.
// Needs Node 18+.
import { execFile, spawn } from 'node:child_process'
import { closeSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Only emit known reasons. Even a short fragment of CLI output can contain credentials.
function accountFailure(text) {
  if (/token[_ ]?expired|refresh_token|invalid_grant|revoked/i.test(text))
    return { kind: 'auth', message: 'Session expired or revoked. Sign in again.' }
  if (/\b401\b|unauthorized|unauthenticated|not (logged|signed) in|login required|signed out|account_deactivated/i.test(text))
    return { kind: 'auth', message: 'Account authorization failed. Sign in again.' }
  // Quota errors often mention the plan or billing page, so check them first. The plural
  // "rate limits" names the read endpoint and appears in ordinary fetch errors.
  if (/\b429\b|rate[_ ]?limit(?!s)|usage[_ ]?limit|insufficient_quota|out of credits|\bquota(?:_exceeded)?\b/i.test(text))
    return { kind: 'quota', message: 'Rate or usage limit reached.' }
  if (/subscription|plan expired|payment required|\b402\b/i.test(text))
    return { kind: 'expired', message: 'Check the account subscription or billing status.' }
  return { kind: 'error', message: 'CLI request failed.' }
}

const healthPath = join(homedir(), '.gemini', 'codex-router', 'account-health.json')

function readAccountHealthMap() {
  try { return JSON.parse(readFileSync(healthPath, 'utf8')) ?? {} } catch { return {} }
}

export function healthyAccounts(pool, provider, now) {
  if (pool.length < 2) return pool
  const health = readAccountHealthMap()
  const healthy = pool.filter(acc => {
    const issue = health[provider + ':' + acc.id]
    if (issue?.kind !== 'auth' && issue?.kind !== 'expired') return true
    const age = now - issue.at
    return !(age >= 0 && age < 24 * 60 * 60 * 1000)
  })
  return healthy.length ? healthy : pool
}

// Both delegates use the router's atomic JSON writer.
export function createAccountTracker(updateRouterJson) {
  function updateAccountHealth(update) {
    try {
      // The staging lock serializes writers. Keep the last snapshot if publication fails.
      updateRouterJson(healthPath, {}, stored => {
        const map = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {}
        update(map)
        return map
      })
    } catch { /* Health tracking must not interrupt delegation. */ }
  }

  function recordAccountHealth(key, kind, message) {
    updateAccountHealth(map => { map[key] = { kind, message, at: Date.now() } })
  }

  function clearAccountHealth(key) {
    if (Object.hasOwn(readAccountHealthMap(), key)) updateAccountHealth(map => { delete map[key] })
  }

  return function trackAccountExit(key, code, signal, diagnostic) {
    if (signal === 'SIGINT' || signal === 'SIGTERM' || [130, 143, 0xc000013a, -1073741510].includes(code)) return
    if (code === 0) return clearAccountHealth(key)
    const { kind, message } = accountFailure(diagnostic)
    recordAccountHealth(key, kind, message)
  }
}

const IS_WIN = process.platform === 'win32'
const LOCAL_ONLY = process.argv.includes('--local')

function killTree(child) {
  if (!child || child.killed) return
  try {
    if (IS_WIN && child.pid) {
      execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {})
    } else {
      child.kill()
    }
  } catch {
    // ignore
  }
}

function queryAppServerLimits(timeoutMs = 8000) {
  return new Promise((resolve) => {
    let child
    try {
      child = spawn('codex', ['app-server', '--stdio'], {
        shell: IS_WIN,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      })
    } catch {
      resolve(null)
      return
    }

    let settled = false
    let buf = ''
    const finish = (val) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      killTree(child)
      resolve(val)
    }

    const timer = setTimeout(() => finish(null), timeoutMs)
    child.on('error', () => finish(null))
    let stderr = Buffer.alloc(0)
    child.stderr?.on('data', chunk => {
      stderr = Buffer.concat([stderr, chunk.subarray(-2048)]).subarray(-2048)
    })
    child.on('close', code => {
      if (settled) return
      const failure = code && accountFailure(stderr.toString('utf8'))
      finish(failure && failure.kind !== 'error' ? { error: { ...failure, at: Date.now() } } : null)
    })
    child.stdin?.on('error', () => {})

    child.stdout?.on('data', (chunk) => {
      buf += chunk.toString('utf8')
      let idx
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim()
        buf = buf.slice(idx + 1)
        if (!line) continue
        let msg
        try {
          msg = JSON.parse(line)
        } catch {
          continue
        }
        if ((msg.id === 1 || msg.id === 2) && msg.error != null) {
          const { code, message } = msg.error
          const failure = accountFailure([code, message || JSON.stringify(msg.error)].join(' '))
          finish({ error: { ...failure, at: Date.now() } })
          return
        }
        if (msg.id === 1) {
          try {
            child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'initialized' }) + '\n')
            child.stdin.write(
              JSON.stringify({
                jsonrpc: '2.0',
                id: 2,
                method: 'account/rateLimits/read',
                params: { excludeResetCreditDetails: false },
              }) + '\n',
            )
          } catch {
            finish(null)
          }
        } else if (msg.id === 2) {
          const res = msg.result
          if (!res || typeof res !== 'object') {
            finish(null)
            return
          }
          const rl = res.rateLimits || res.rateLimitsByLimitId?.codex
          const toWin = (w) =>
            w && typeof w.usedPercent === 'number'
              ? {
                  used: Math.round(w.usedPercent * 10) / 10,
                  minutes: Number(w.windowDurationMins) || 0,
                  resetsAt: (Number(w.resetsAt) || 0) * 1000,
                }
              : undefined

          const rc = res.rateLimitResetCredits
          let resetCredits
          if (rc && typeof rc === 'object' && typeof rc.availableCount === 'number') {
            const expiresAtList = []
            if (Array.isArray(rc.credits)) {
              for (const c of rc.credits) {
                if (c && typeof c.expiresAt === 'number' && c.expiresAt > 0) {
                  expiresAtList.push(c.expiresAt * 1000)
                }
              }
            }
            expiresAtList.sort((a, b) => a - b)
            const nextExpiresAt = expiresAtList[0] || 0
            resetCredits = {
              availableCount: Math.max(0, Math.floor(rc.availableCount)),
              ...(nextExpiresAt ? { nextExpiresAt } : {}),
              ...(expiresAtList.length ? { expiresAtList } : {}),
            }
          }

          finish({
            live: true,
            at: Date.now(),
            plan: String(rl?.planType || ''),
            p: toWin(rl?.primary),
            s: toWin(rl?.secondary),
            ...(resetCredits ? { resetCredits } : {}),
          })
          return
        }
      }
    })

    try {
      child.stdin.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            clientInfo: { name: 'codex-router', version: '0.3.1' },
            capabilities: { experimentalApi: true },
          },
        }) + '\n',
      )
    } catch {
      finish(null)
    }
  })
}

function readLocalSessionLimits() {
  const root = join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'sessions')
  const TAIL = 768 * 1024
  const DAYS = 4
  const FILES = 8

  const names = (dir, wantDir) => {
    try {
      return readdirSync(dir, { withFileTypes: true })
        .filter((e) => (wantDir ? e.isDirectory() : e.isFile() && e.name.endsWith('.jsonl')))
        .map((e) => e.name)
        .sort()
        .reverse()
    } catch {
      return []
    }
  }

  const days = []
  outer: for (const y of names(root, true)) {
    for (const m of names(join(root, y), true)) {
      for (const d of names(join(root, y, m), true)) {
        days.push(join(root, y, m, d))
        if (days.length >= DAYS) break outer
      }
    }
  }

  const files = []
  for (const day of days) {
    for (const f of names(day, false)) {
      const p = join(day, f)
      try {
        files.push({ p, t: statSync(p).mtimeMs })
      } catch {
        // gone while we looked
      }
    }
  }
  files.sort((a, b) => b.t - a.t)

  function lastLimits(path) {
    let fd
    try {
      fd = openSync(path, 'r')
      const size = statSync(path).size
      const from = Math.max(0, size - TAIL)
      const buf = Buffer.alloc(size - from)
      readSync(fd, buf, 0, buf.length, from)
      const lines = buf.toString('utf8').split('\n')
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i]
        if (!line.includes('"rate_limits"') || !line.includes('"used_percent"')) continue
        try {
          const o = JSON.parse(line)
          const rl = o?.payload?.rate_limits
          if (!rl || (rl.limit_id && rl.limit_id !== 'codex')) continue
          return { at: Date.parse(o.timestamp) || 0, rl }
        } catch {
          // a line cut at the edge of the tail
        }
      }
    } catch {
      // unreadable file
    } finally {
      if (fd !== undefined) closeSync(fd)
    }
    return null
  }

  const win = (w) =>
    w && typeof w.used_percent === 'number'
      ? {
          used: Math.round(w.used_percent * 10) / 10,
          minutes: Number(w.window_minutes) || 0,
          resetsAt: (Number(w.resets_at) || 0) * 1000,
        }
      : undefined

  let best = null
  for (const f of files.slice(0, FILES)) {
    const r = lastLimits(f.p)
    if (r && (!best || r.at > best.at)) best = r
  }

  if (!best) return null
  return {
    at: best.at,
    plan: best.rl.plan_type || '',
    p: win(best.rl.primary),
    s: win(best.rl.secondary),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const live = LOCAL_ONLY ? null : await queryAppServerLimits()
  const result = live?.live ? live : readLocalSessionLimits() || {}
  if (live?.error) result.authError = live.error
  console.log(JSON.stringify(result))
}
