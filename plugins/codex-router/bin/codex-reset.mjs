#!/usr/bin/env node
// codex-reset.mjs - consumes one banked Codex rate-limit reset credit via `codex app-server --stdio`.
// Prints one JSON line: {"ok":true,"outcome":"reset"|"nothingToReset"|"noCredit"|"alreadyRedeemed"}
// or {"ok":false,"error":"..."}. Needs Node 18+.
import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'

const IS_WIN = process.platform === 'win32'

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

function consumeResetCredit(timeoutMs = 15000) {
  return new Promise((resolve) => {
    let child
    try {
      child = spawn('codex', ['app-server', '--stdio'], {
        shell: IS_WIN,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      })
    } catch (e) {
      resolve({ ok: false, error: e instanceof Error ? e.message : String(e) })
      return
    }

    let settled = false
    let buf = ''
    let stderr = ''
    const finish = (val) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      killTree(child)
      resolve(val)
    }

    const timer = setTimeout(() => finish({ ok: false, error: 'Timed out waiting for codex app-server' }), timeoutMs)
    child.on('error', (err) => finish({ ok: false, error: err.message }))
    child.on('close', () => finish({ ok: false, error: stderr.trim() || 'codex app-server exited unexpectedly' }))
    child.stdin?.on('error', () => {})
    child.stderr?.on('data', (d) => {
      stderr += d.toString('utf8')
    })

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
        if (msg.id === 1) {
          try {
            child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'initialized' }) + '\n')
            child.stdin.write(
              JSON.stringify({
                jsonrpc: '2.0',
                id: 2,
                method: 'account/rateLimitResetCredit/consume',
                params: { idempotencyKey: randomUUID() },
              }) + '\n',
            )
          } catch (e) {
            finish({ ok: false, error: e instanceof Error ? e.message : String(e) })
          }
        } else if (msg.id === 2) {
          if (msg.error) {
            finish({ ok: false, error: msg.error.message || JSON.stringify(msg.error) })
            return
          }
          const outcome = String(msg.result?.outcome || '')
          finish({ ok: outcome === 'reset', outcome })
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
    } catch (e) {
      finish({ ok: false, error: e instanceof Error ? e.message : String(e) })
    }
  })
}

const out = await consumeResetCredit()
console.log(JSON.stringify(out))
