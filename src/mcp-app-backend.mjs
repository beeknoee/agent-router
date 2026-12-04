// Bundled with the shared IDE state readers for the standalone Desktop plugin.
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { HOST_STRINGS } from './i18n.ts'
import { logActivity, shortId } from './logger.ts'
import {
  checkAntigravityLimits, checkCodexLimits, checkCodexStatus, readCodexAccount,
  readCodexLedger, runCodexLogout, runCodexResetQuota, startCodexLogin,
} from './metrics.ts'
import {
  CONFIG_PATH, DATA_DIR, applyGuard, readGuardOn, readPriorityDefault, readPriorityMode,
  readPriorityOverride, readRecentSessions, readRunningTasks, readWriteDefault, readWriteMode,
  readWriteOverride, toggleGuard, toggleOff, togglePriority, togglePriorityDefault,
  toggleWrite, toggleWriteDefault,
} from './state.ts'

const bin = dirname(fileURLToPath(import.meta.url))
const prefsPath = join(DATA_DIR, 'ui-prefs.json')
let selectedSessionId = ''
let newestKey = ''
let tokenScope = 'session'
let authBusy = 'idle'
let resetBusy = false
let login
let loginUrl = ''
let notice = ''
let noticeUntil = 0

function readObject(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) || {}
  } catch {
    return {}
  }
}

function preferences() {
  const prefs = readObject(prefsPath)
  return {
    lang: prefs.lang === 'vi' ? 'vi' : 'en',
    codexCompact: prefs.codexCompact === true,
    agyCompact: prefs.agyCompact === true,
  }
}

function savePreference(key, value) {
  mkdirSync(DATA_DIR, { recursive: true })
  const temp = prefsPath + '.' + randomUUID()
  writeFileSync(temp, JSON.stringify({ ...preferences(), [key]: value }) + '\n', 'utf8')
  renameSync(temp, prefsPath)
}

function reservePercent() {
  const value = readObject(CONFIG_PATH).reserve_percent
  return Number.isFinite(value) && value >= 0 ? Math.min(100, Math.round(value)) : 20
}

function sessionsAndSelection(requestedSessionId = '') {
  const sessions = readRecentSessions()
  if (requestedSessionId && sessions.some(s => s.conversationId === requestedSessionId)) {
    return { sessions, activeId: requestedSessionId }
  }
  const newest = sessions[0]
  const key = newest ? newest.conversationId + ':' + newest.updatedAt : ''
  if (key !== newestKey || !sessions.some(s => s.conversationId === selectedSessionId)) {
    newestKey = key
    selectedSessionId = newest?.conversationId || ''
  }
  return { sessions, activeId: selectedSessionId }
}

function showNotice(message) {
  notice = message
  noticeUntil = Date.now() + 6000
}

// Coalesce simultaneous polls from both panes. Local flags, ledger and activity
// are read on every snapshot, independently of the more expensive CLI probes.
let probe
let probeLang
let expiresAt = 0
let probing = false
function metrics(lang, refresh) {
  if (!probe || (!probing && (refresh || Date.now() >= expiresAt || probeLang !== lang))) {
    probing = true
    probeLang = lang
    expiresAt = Date.now() + 15000
    probe = Promise.all([checkCodexStatus(bin), checkCodexLimits(bin), checkAntigravityLimits(lang)])
      .finally(() => { probing = false })
  }
  return probe
}

export async function buildPanelSnapshot({ refresh = false, sessionId = '' } = {}) {
  const [codexStatus, codexLimits, agyLimits] = await metrics(preferences().lang, refresh)
  const prefs = preferences()
  const { sessions, activeId } = sessionsAndSelection(sessionId)
  const reserve = reservePercent()
  return {
    ...prefs, sessions, selectedSessionId: activeId, tokenScope, codexStatus, codexLimits, agyLimits,
    codexAccount: readCodexAccount(), reservePercent: reserve,
    offState: applyGuard(codexLimits, reserve), guardOn: readGuardOn(),
    priorityOn: readPriorityMode(activeId), priorityDefault: readPriorityDefault(),
    priorityInherited: readPriorityOverride(activeId) === null,
    writeOn: readWriteMode(activeId), writeDefault: readWriteDefault(),
    writeInherited: readWriteOverride(activeId) === null,
    running: readRunningTasks(), ledger: readCodexLedger(tokenScope === 'session' ? activeId : undefined),
    authBusy, resetBusy, loginUrl, notice: Date.now() < noticeUntil ? notice : undefined, updatedAt: Date.now(),
  }
}

function finishAuth(result) {
  authBusy = 'idle'
  login = undefined
  loginUrl = ''
  expiresAt = 0
  showNotice(result.message)
}

process.once('exit', () => login?.cancel())

export async function handleAppAction(args) {
  const { action } = args
  const reqSessionId = typeof args.sessionId === 'string' ? args.sessionId : ''
  const { lang } = preferences()
  const t = HOST_STRINGS[lang]
  if (action !== 'getState') {
    logActivity('app', 'ui_action', { action, session: shortId(reqSessionId) })
  }
  switch (action) {
    case 'getState':
      break
    case 'refresh': {
      const snapshot = await buildPanelSnapshot({ refresh: true, sessionId: reqSessionId })
      return { ...snapshot, notice: t.noticeRefreshed }
    }
    case 'toggleOff':
    case 'toggleGuard': {
      const [, limits] = await metrics(lang, false)
      const toggle = action === 'toggleOff' ? toggleOff : toggleGuard
      showNotice(toggle(limits, reservePercent(), lang).message)
      break
    }
    case 'togglePriorityDefault':
      showNotice(togglePriorityDefault(lang).message)
      break
    case 'toggleWriteDefault':
      showNotice(toggleWriteDefault(lang).message)
      break
    case 'selectSession':
    case 'toggleWrite':
    case 'togglePriority': {
      const { sessions, activeId } = sessionsAndSelection(reqSessionId)
      const id = reqSessionId || (action === 'selectSession' ? '' : activeId)
      if (!sessions.some(s => s.conversationId === id)) showNotice(t.noticeInvalidSession)
      else if (action === 'selectSession') {
        selectedSessionId = id
        return buildPanelSnapshot({ sessionId: id })
      } else {
        const res = (action === 'toggleWrite' ? toggleWrite : togglePriority)(id, lang)
        showNotice(res.message)
        return buildPanelSnapshot({ sessionId: id })
      }
      break
    }
    case 'setScope':
      if (!['all', 'session'].includes(args.scope)) throw new Error('Invalid token scope')
      tokenScope = args.scope
      break
    case 'setLanguage':
      if (!['en', 'vi'].includes(args.lang)) throw new Error('Invalid language')
      savePreference('lang', args.lang)
      notice = ''
      break
    case 'setCompact':
      if (!['codex', 'agy'].includes(args.card) || typeof args.compact !== 'boolean') throw new Error('Invalid card preference')
      savePreference(args.card + 'Compact', args.compact)
      break
    case 'codexLogin':
      if (authBusy === 'idle') {
        authBusy = 'login'
        showNotice(t.noticeOpeningLogin)
        login = startCodexLogin(url => { loginUrl = url }, lang)
        void login.done.then(finishAuth)
      }
      break
    case 'cancelLogin':
      login?.cancel()
      break
    case 'codexLogout':
      if (authBusy === 'idle') {
        authBusy = 'logout'
        showNotice(t.noticeLoggingOut)
        await runCodexLogout(lang).then(finishAuth)
      }
      break
    case 'codexResetQuota':
      if (!resetBusy) {
        resetBusy = true
        try {
          const res = await runCodexResetQuota(bin, lang)
          logActivity('app', 'reset_quota', { ok: res.ok, outcome: res.outcome || '' })
          expiresAt = 0
          showNotice(res.message)
          return await buildPanelSnapshot({ refresh: true, sessionId: reqSessionId })
        } finally {
          resetBusy = false
        }
      }
      break
    default:
      throw new Error('Unknown Codex Router app action')
  }
  return buildPanelSnapshot({ sessionId: reqSessionId })
}
