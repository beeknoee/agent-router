// logger.mjs - Lightweight always-on rotating JSONL activity log for codex-router.
// Writes to ~/.gemini/codex-router/logs/activity.jsonl (rotates at 512 KiB, keeps 1 backup).
// Never logs prompts, file contents, credentials, or secrets.
import { appendFileSync, mkdirSync, renameSync, statSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const LOG_DIR = join(homedir(), '.gemini', 'codex-router', 'logs')
export const ACTIVITY_LOG_PATH = join(LOG_DIR, 'activity.jsonl')
const BACKUP_LOG_PATH = join(LOG_DIR, 'activity.1.jsonl')
const MAX_BYTES = 512 * 1024

export function shortId(id) {
  if (typeof id !== 'string' || !id) return ''
  return id.slice(0, 8)
}

export function logActivity(src, event, fields = {}) {
  try {
    mkdirSync(LOG_DIR, { recursive: true })
    try {
      const st = statSync(ACTIVITY_LOG_PATH)
      if (st.size >= MAX_BYTES) {
        try { unlinkSync(BACKUP_LOG_PATH) } catch {}
        try { renameSync(ACTIVITY_LOG_PATH, BACKUP_LOG_PATH) } catch {}
      }
    } catch {
      // file does not exist yet
    }
    const entry = {
      ts: new Date().toISOString(),
      src,
      event,
      ...fields,
    }
    appendFileSync(ACTIVITY_LOG_PATH, JSON.stringify(entry) + '\n', 'utf8')
  } catch {
    // non-fatal: never break hooks or MCP server on log errors
  }
}
