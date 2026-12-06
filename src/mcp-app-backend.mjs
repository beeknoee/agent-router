// Bundled with the shared IDE state readers for the standalone Desktop plugin.
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { HOST_STRINGS } from './i18n.ts'
import { logActivity, shortId } from './logger.ts'
import {
  checkAntigravityLimits, probeAllCodexAccounts,
  readCodexLedger, readCodexLedgerByAccount, runCodexLogout, runCodexResetQuota, startCodexLogin,
} from './metrics.ts'
import {
  CONFIG_PATH, DATA_DIR, addCodexAccount, applyGuardMulti, readCodexAccountsStore,
  readGuardOn, readPriorityDefault, readPriorityMode, readPriorityOverride,
  readRecentSessions, readRunningTasks, readWriteDefault, readWriteMode,
  readWriteOverride, removeCodexAccount, setActiveCodexAccount, toggleCodexAccountLock, toggleGuard,
  toggleOff, togglePriority, togglePriorityDefault, toggleWrite, toggleWriteDefault,
} from './state.ts'

const bin = dirname(fileURLToPath(import.meta.url))
const prefsPath = join(DATA_DIR, 'ui-prefs.json')
let selectedSessionId = ''
let newestKey = ''
let tokenScope = 'session'
let authBusy = 'idle'
let authAccountId = ''
let resetBusy = false
let resetAccountId = ''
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
  const codexCompactMap = (prefs.codexCompactMap && typeof prefs.codexCompactMap === 'object' && !Array.isArray(prefs.codexCompactMap))
    ? prefs.codexCompactMap
    : {}
  return {
    lang: prefs.lang === 'vi' ? 'vi' : 'en',
    codexCompact: prefs.codexCompact === true,
    codexCompactMap,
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
    probe = Promise.all([probeAllCodexAccounts(bin, true), checkAntigravityLimits(lang)])
      .finally(() => { probing = false })
  }
  return probe
}

function findAccountHome(accountId) {
  const store = readCodexAccountsStore()
  const found = store.accounts.find((a) => a.id === accountId) || store.accounts.find((a) => a.id === store.activeId) || store.accounts[0]
  return { id: found?.id || 'default', label: found?.label || 'TK 1', codexHome: found?.codexHome || undefined }
}

export async function buildPanelSnapshot({ refresh = false, sessionId = '' } = {}) {
  const [accountsProbe, agyLimits] = await metrics(preferences().lang, refresh)
  const prefs = preferences()
  const { sessions, activeId } = sessionsAndSelection(sessionId)
  const reserve = reservePercent()
  const liveStore = readCodexAccountsStore()
  const lockMap = new Map(liveStore.accounts.map((a) => [a.id, Boolean(a.locked)]))
  const codexAccounts = (accountsProbe?.slots || []).map((s) => {
    const locked = lockMap.get(s.id) ?? Boolean(s.locked)
    return { ...s, locked, isActive: s.id === liveStore.activeId && !locked }
  })
  const activeSlot = codexAccounts.find((s) => s.isActive) || codexAccounts.find((s) => !s.locked) || codexAccounts[0]
  const signedInLimits = codexAccounts.filter((s) => s.status === 'ok' && !s.locked).map((s) => s.limits)
  const codexStatus = codexAccounts.some((s) => s.status === 'ok')
    ? 'ok'
    : (activeSlot?.status || 'unknown')
  const codexLimits = activeSlot?.limits || { at: 0, plan: '' }
  const codexAccount = activeSlot?.account || {}
  return {
    ...prefs, sessions, selectedSessionId: activeId, tokenScope,
    codexStatus, codexLimits, agyLimits, codexAccount,
    codexAccounts, activeAccountId: liveStore.activeId,
    reservePercent: reserve,
    offState: applyGuardMulti(signedInLimits.length ? signedInLimits : [codexLimits], reserve),
    guardOn: readGuardOn(),
    priorityOn: readPriorityMode(activeId), priorityDefault: readPriorityDefault(),
    priorityInherited: readPriorityOverride(activeId) === null,
    writeOn: readWriteMode(activeId), writeDefault: readWriteDefault(),
    writeInherited: readWriteOverride(activeId) === null,
    running: readRunningTasks(),
    ledger: tokenScope === 'account'
      ? readCodexLedgerByAccount()
      : readCodexLedger(tokenScope === 'session' ? activeId : undefined),
    authBusy, authAccountId, resetBusy, resetAccountId, loginUrl,
    notice: Date.now() < noticeUntil ? notice : undefined, updatedAt: Date.now(),
  }
}

function finishAuth(result) {
  authBusy = 'idle'
  authAccountId = ''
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
      const [accountsProbe] = await metrics(lang, false)
      const activeSlot = (accountsProbe?.slots || []).find((s) => s.isActive) || accountsProbe?.slots?.[0]
      const limits = activeSlot?.limits || { at: 0, plan: '' }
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
      if (!['all', 'session', 'account'].includes(args.scope)) throw new Error('Invalid token scope')
      tokenScope = args.scope
      break
    case 'setLanguage':
      if (!['en', 'vi'].includes(args.lang)) throw new Error('Invalid language')
      savePreference('lang', args.lang)
      notice = ''
      break
    case 'setCompact':
      if (!['codex', 'agy'].includes(args.card) || typeof args.compact !== 'boolean') throw new Error('Invalid card preference')
      if (args.card === 'codex' && typeof args.accountId === 'string' && args.accountId) {
        const curMap = { ...preferences().codexCompactMap, [args.accountId]: args.compact }
        savePreference('codexCompactMap', curMap)
      } else {
        savePreference(args.card + 'Compact', args.compact)
      }
      break
    case 'addCodexAccount':
      if (authBusy === 'idle') {
        const added = addCodexAccount()
        if (!added.ok || !added.account) {
          showNotice(lang === 'vi' ? 'Đã đạt số tài khoản tối đa.' : 'Maximum number of accounts reached.')
          break
        }
        expiresAt = 0
        authBusy = 'login'
        authAccountId = added.account.id
        showNotice(t.noticeOpeningLogin)
        login = startCodexLogin(url => { loginUrl = url }, lang, added.account.codexHome)
        void login.done.then(finishAuth)
        return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId })
      }
      break
    case 'removeCodexAccount': {
      const targetId = typeof args.accountId === 'string' ? args.accountId : ''
      if (targetId && targetId !== 'default') {
        const removed = removeCodexAccount(targetId)
        if (removed.ok) {
          expiresAt = 0
          showNotice(lang === 'vi' ? 'Đã xoá hồ sơ tài khoản Codex.' : 'Removed Codex account profile.')
          return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId })
        }
      }
      break
    }
    case 'selectCodexAccount': {
      const targetId = typeof args.accountId === 'string' ? args.accountId : ''
      if (targetId) {
        const res = setActiveCodexAccount(targetId)
        if (res.ok) {
          const picked = res.store.accounts.find((a) => a.id === targetId)
          showNotice(lang === 'vi' ? `Đang dùng ${picked?.label || targetId} cho request Codex tiếp theo.` : `Switched active Codex account to ${picked?.label || targetId}.`)
        } else if (res.reason === 'locked') {
          showNotice(lang === 'vi' ? 'Tài khoản này đang bị khoá — hãy mở khoá trước khi dùng.' : 'This account is locked — unlock it first.')
        }
      }
      break
    }
    case 'toggleCodexAccountLock': {
      const targetId = typeof args.accountId === 'string' ? args.accountId : ''
      if (targetId) {
        const res = toggleCodexAccountLock(targetId)
        if (res.ok) {
          showNotice(res.locked
            ? (lang === 'vi' ? `Đã khoá ${res.label} — plugin sẽ không dùng tài khoản này.` : `Locked ${res.label} — plugin will skip this account.`)
            : (lang === 'vi' ? `Đã mở khoá ${res.label}.` : `Unlocked ${res.label}.`))
        }
      }
      break
    }
    case 'codexLogin':
      if (authBusy === 'idle') {
        const acc = findAccountHome(typeof args.accountId === 'string' ? args.accountId : '')
        authBusy = 'login'
        authAccountId = acc.id
        showNotice(t.noticeOpeningLogin)
        login = startCodexLogin(url => { loginUrl = url }, lang, acc.codexHome)
        void login.done.then(finishAuth)
      }
      break
    case 'cancelLogin':
      login?.cancel()
      break
    case 'codexLogout':
      if (authBusy === 'idle') {
        const acc = findAccountHome(typeof args.accountId === 'string' ? args.accountId : '')
        authBusy = 'logout'
        authAccountId = acc.id
        showNotice(t.noticeLoggingOut)
        await runCodexLogout(lang, acc.codexHome).then(finishAuth)
      }
      break
    case 'codexResetQuota':
      if (!resetBusy) {
        const acc = findAccountHome(typeof args.accountId === 'string' ? args.accountId : '')
        resetBusy = true
        resetAccountId = acc.id
        try {
          const res = await runCodexResetQuota(bin, lang, acc.codexHome)
          logActivity('app', 'reset_quota', { ok: res.ok, outcome: res.outcome || '', account: acc.id })
          expiresAt = 0
          showNotice(res.message)
          return await buildPanelSnapshot({ refresh: true, sessionId: reqSessionId })
        } finally {
          resetBusy = false
          resetAccountId = ''
        }
      }
      break
    default:
      throw new Error('Unknown Codex Router app action')
  }
  return buildPanelSnapshot({ sessionId: reqSessionId })
}
