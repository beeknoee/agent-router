// Bundled with the shared IDE state readers for the standalone Desktop plugin.
import { spawn } from 'node:child_process'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import manifest from '../package.json' with { type: 'json' }
import { checkAllUpdates, updateCliTool } from './updates.ts'
import { runDoctorAutoFix, runDoctorChecks } from './doctor.ts'
import { HOST_STRINGS, WEBVIEW_STRINGS, isSupportedLang } from './i18n.ts'
import {
  addClaudeAccount, clearClaudeAccountCaches, pinClaudeSessionAccount, pinSessionProvider, probeAllClaudeAccounts, readClaudeAccountsStore, readClaudeCliConfig,
  readClaudeSessionAccountId, removeClaudeAccount, reorderClaudeAccounts, resetClaudeModelRouting, runClaudeLogout, saveClaudeModelRouting,
  setActiveClaudeAccount, setActiveCliProvider, setClaudeCliMode, setClaudeShowCard, toggleClaudeAccountLock, toPublicClaudeState,
} from './claude-cli.ts'
import { readAllAddonsStatus, toggleAddon, uninstallAddon } from './addons.ts'
import {
  readCodexModelCatalog, readCodexModelRouting, resetCodexModelRouting, saveCodexModelRouting,
} from './routing.ts'
import {
  addBeeModel, clearBeeApiKey, fetchBeeAccountInfo, fetchBeeCatalogModels,
  readBeeApiConfig, removeBeeModel, resetBeeModelRouting, saveBeeModelRouting, selectBeeModel, setBeeApiMode, setBeeShowCard,
  testBeeApiConnection, toPublicBeeState, updateBeeApiSettings,
} from './bee-api.ts'
import { toProviderTestResult } from './ui/types.ts'
import {
  addProviderModel, clearProviderApiKey, fetchProviderCatalogModels, readProviderApiConfig, removeProviderModel,
  resetProviderModelRouting, saveProviderModelRouting, selectProviderModel, setProviderApiMode, setProviderShowCard,
  testProviderApiConnection, toPublicProviderApiState, updateProviderApiSettings,
} from './provider-apis.ts'
import { logActivity, shortId } from './logger.ts'
import {
  checkAntigravityLimits, clearAccountHealthEntry, probeAllCodexAccounts,
  readPanelLedger, runCodexLogout, runCodexResetQuota, startCodexLogin,
} from './metrics.ts'
import {
  addCodexAccount, applyGuardMulti, cancelRunningTaskById, pinSessionAccount, readAccountStrategy, readCodexAccountsStore,
  isStringArray, isTokenScope, readGuardOn, readPriorityDefault, readPriorityMode, readPriorityOverride,
  readRecentSessions, readReservePercent, readRunningTasks, readSessionAccountId, readUiPrefs, readWriteDefault, readWriteMode,
  readWriteOverride, removeCodexAccount, reorderCodexAccounts, setActiveCodexAccount, setReservePercentConfig, toggleAccountStrategy, toggleCodexAccountLock, toggleGuard,
  toggleOff, togglePriority, togglePriorityDefault, toggleWrite, toggleWriteDefault, writeUiPrefs,
} from './state.ts'

const bin = dirname(fileURLToPath(import.meta.url))
const CURRENT_VERSION = manifest.version
let updates
let doctorReport
let selectedSessionId = ''
let newestKey = ''
let tokenScope = readUiPrefs().tokenScope ?? 'session'
let authBusy = 'idle'
let authAccountId = ''
let resetBusy = false
let resetAccountId = ''
let login
let loginUrl = ''
let notice = ''
let noticeUntil = 0

function preferences() {
  const prefs = readUiPrefs()
  return {
    lang: isSupportedLang(prefs.lang) ? prefs.lang : 'en',
    minimalMode: prefs.minimalMode === true,
    cardOrder: prefs.cardOrder,
    codexCompact: prefs.codexCompact === true,
    claudeCompact: prefs.claudeCompact === true,
    codexCompactMap: prefs.codexCompactMap ?? {},
    agyCompact: prefs.agyCompact === true,
  }
}

function savePreference(key, value) {
  writeUiPrefs({ [key]: value })
}

function reservePercent() {
  return readReservePercent()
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
// Stale-while-revalidate: once we have a cached metrics tuple, never block UI
// interactions waiting for slow CLI/network probes unless refresh === true.
let probe
let lastMetrics
let probeLang
let expiresAt = 0
let probing = false
let probeGeneration = 0
let cachedBeeCatalog = []
let lastBeeTestResult = undefined
const cachedProviderCatalog = { openai: [], claude: [] }
const lastProviderTestResult = {}
const providerRequest = { openai: 0, claude: 0 }
function invalidateMetrics() {
  lastMetrics = undefined
  expiresAt = 0
  probe = undefined
}
function startMetricsProbe(lang, refresh = false) {
  const gen = ++probeGeneration
  probing = true
  probeLang = lang
  expiresAt = Date.now() + 15000
  const beeCfg = readBeeApiConfig()
  probe = Promise.all([
    probeAllCodexAccounts(bin, true),
    checkAntigravityLimits(lang),
    fetchBeeAccountInfo(beeCfg),
    readAllAddonsStatus(),
    probeAllClaudeAccounts(refresh),
  ]).then((result) => {
    if (gen === probeGeneration && probe) lastMetrics = result
    return result
  }).finally(() => {
    if (gen === probeGeneration) probing = false
  })
  return probe
}
function metrics(lang, refresh) {
  const stale = Date.now() >= expiresAt || probeLang !== lang
  if (refresh) {
    return startMetricsProbe(lang, refresh)
  }
  if (lastMetrics) {
    if (stale && !probing) {
      void startMetricsProbe(lang).catch(() => {})
    }
    return Promise.resolve(lastMetrics)
  }
  if (!probe || (stale && !probing)) {
    return startMetricsProbe(lang)
  }
  return probe
}

async function liveCodexIds(lang) {
  const [accountsProbe] = await metrics(lang, false)
  return (accountsProbe?.slots || []).filter(slot => slot.limits?.live).map(slot => slot.id)
}

// Undefined for a removed account, so its actions never reach another account or ~/.codex.
function findAccountHome(accountId) {
  const store = readCodexAccountsStore()
  const found = store.accounts.find((a) => a.id === (accountId || store.activeId))
  return found && { id: found.id, label: found.label, codexHome: found.codexHome || undefined }
}

function activeClaudeAccountId(store, strategy, sessionId) {
  const pin = strategy === 'smart' && sessionId ? readClaudeSessionAccountId(sessionId) : ''
  return store.accounts.find(account => account.id === pin && !account.locked)?.id ?? store.activeId
}

export async function buildPanelSnapshot({ refresh = false, sessionId = '' } = {}) {
  void checkAllUpdates(CURRENT_VERSION, false).then(result => { updates = result })
  const [accountsProbe, agyLimits, beeAccount, addons, claudeProbe] = await metrics(preferences().lang, refresh)
  const prefs = preferences()
  const savedScope = readUiPrefs().tokenScope
  if (savedScope) tokenScope = savedScope
  const { sessions, activeId } = sessionsAndSelection(sessionId)
  const reserve = reservePercent()
  const beeCfg = readBeeApiConfig()
  const liveStore = readCodexAccountsStore()
  const accountStrategy = readAccountStrategy()
  const claudeStore = readClaudeAccountsStore()
  const claudeId = activeClaudeAccountId(claudeStore, accountStrategy, activeId)
  const slots = claudeStore.accounts.map(account => {
    const probe = claudeProbe.slots.find(slot => slot.id === account.id)
    return { ...account, status: probe?.status ?? 'unknown', account: probe?.account, limits: probe?.limits, healthError: probe?.healthError,
      isDefault: account.id === 'default', isActive: account.id === claudeId && !account.locked, locked: !!account.locked }
  })
  const activeProbe = slots.find(slot => slot.id === claudeId)
  const lockMap = new Map(liveStore.accounts.map((a) => [a.id, Boolean(a.locked)]))
  const sessionPinnedId = accountStrategy === 'smart' && activeId ? readSessionAccountId(activeId) : ''
  const effectiveActiveAccountId = (sessionPinnedId && lockMap.has(sessionPinnedId) && !lockMap.get(sessionPinnedId))
    ? sessionPinnedId
    : liveStore.activeId
  const codexAccounts = liveStore.accounts.map(account => {
    // Include accounts that are not probed yet: an empty list tells the UI there are none.
    const slot = accountsProbe?.slots.find(s => s.id === account.id) ?? {
      id: account.id, codexHome: account.codexHome, isDefault: account.id === 'default', status: 'unknown',
      account: account.lastEmail ? { email: account.lastEmail } : {}, limits: { at: 0, plan: '' },
    }
    const locked = Boolean(account.locked)
    return { ...slot, label: account.label, locked, isActive: account.id === effectiveActiveAccountId && !locked }
  })
  const activeSlot = codexAccounts.find((s) => s.isActive) || codexAccounts.find((s) => !s.locked) || codexAccounts[0]
  const signedInLimits = codexAccounts.filter((s) => s.status === 'ok' && !s.locked).map((s) => s.limits)
  const codexStatus = codexAccounts.some((s) => s.status === 'ok')
    ? 'ok'
    : (activeSlot?.status || 'unknown')
  const codexLimits = activeSlot?.limits || { at: 0, plan: '' }
  const codexAccount = activeSlot?.account || {}
  const panelLedger = readPanelLedger(activeId, effectiveActiveAccountId, tokenScope)
  return {
    ...prefs, sessions, selectedSessionId: activeId, tokenScope,
    updates, doctorReport, ...panelLedger,
    codexStatus, codexLimits, agyLimits, codexAccount,
    claudeCli: toPublicClaudeState(readClaudeCliConfig(), activeProbe, { activeId: claudeId, slots }),
    codexAccounts, activeAccountId: effectiveActiveAccountId,
    beeApi: toPublicBeeState(beeCfg, beeAccount, cachedBeeCatalog),
    beeTestResult: lastBeeTestResult,
    openaiApi: toPublicProviderApiState('openai', readProviderApiConfig('openai'), cachedProviderCatalog.openai),
    openaiTestResult: lastProviderTestResult.openai,
    claudeApi: toPublicProviderApiState('claude', readProviderApiConfig('claude'), cachedProviderCatalog.claude),
    claudeTestResult: lastProviderTestResult.claude,
    codexRouting: readCodexModelRouting(),
    codexModels: readCodexModelCatalog(activeSlot?.codexHome || undefined),
    addons: Array.isArray(addons) ? addons : [],
    reservePercent: reserve,
    offState: applyGuardMulti(signedInLimits.length || !liveStore.accounts.length ? signedInLimits : [codexLimits], reserve),
    accountStrategy,
    guardOn: readGuardOn(),
    priorityOn: readPriorityMode(activeId), priorityDefault: readPriorityDefault(),
    priorityInherited: readPriorityOverride(activeId) === null,
    writeOn: readWriteMode(activeId), writeDefault: readWriteDefault(),
    writeInherited: readWriteOverride(activeId) === null,
    running: readRunningTasks(),
    authBusy, authAccountId, resetBusy, resetAccountId, loginUrl,
    notice: Date.now() < noticeUntil ? notice : undefined, updatedAt: Date.now(),
  }
}

function finishAuth(result) {
  authBusy = 'idle'
  authAccountId = ''
  login = undefined
  loginUrl = ''
  invalidateMetrics()
  showNotice(result.message)
}

// The shared launcher only reports spawn. Desktop also needs the login exit event.
function startClaudeLogin(configDir, accountId) {
  return new Promise(resolve => {
    const child = spawn('claude', ['auth', 'login'], {
      shell: process.platform === 'win32', detached: true, stdio: 'ignore', windowsHide: true,
      env: configDir ? { ...process.env, CLAUDE_CONFIG_DIR: configDir } : process.env,
    })
    child.once('error', () => resolve({ ok: false, message: 'Could not start Claude login.' }))
    child.once('exit', () => {
      clearClaudeAccountCaches(accountId, configDir)
      invalidateMetrics()
    })
    child.once('spawn', () => {
      child.unref()
      resolve({ ok: true, message: 'Opening Claude login...' })
    })
  })
}

process.once('exit', () => login?.cancel())

async function handleProviderApiAction(args, lang) {
  const { provider } = args
  if (provider !== 'openai' && provider !== 'claude') return

  switch (args.action) {
    case 'providerApiSetMode':
      setProviderApiMode(provider, args.mode)
      break
    case 'providerApiUpdateSettings': {
      const result = updateProviderApiSettings(provider, { apiKey: args.apiKey, showCard: args.showCard })
      if (!result.ok) {
        if (result.error) showNotice(result.error)
      } else if (typeof args.apiKey === 'string' && args.apiKey.trim()) {
        providerRequest[provider]++
        cachedProviderCatalog[provider] = []
        lastProviderTestResult[provider] = undefined
      }
      break
    }
    case 'providerApiClearKey':
      clearProviderApiKey(provider)
      providerRequest[provider]++
      cachedProviderCatalog[provider] = []
      lastProviderTestResult[provider] = undefined
      break
    case 'providerApiTest': {
      const request = ++providerRequest[provider]
      const result = await testProviderApiConnection(provider, args.apiKey)
      if (request !== providerRequest[provider]) return
      lastProviderTestResult[provider] = toProviderTestResult(provider, result)
      if (result.ok && result.models) cachedProviderCatalog[provider] = result.models
      break
    }
    case 'providerApiFetchCatalog': {
      const request = ++providerRequest[provider]
      const models = await fetchProviderCatalogModels(provider, args.apiKey)
      if (request === providerRequest[provider]) cachedProviderCatalog[provider] = models
      break
    }
    case 'providerApiAddModel': {
      const result = addProviderModel(provider, args.modelId)
      if (!result.ok && result.error) showNotice(result.error)
      break
    }
    case 'providerApiRemoveModel':
      removeProviderModel(provider, args.modelId)
      break
    case 'providerApiSelectModel':
      selectProviderModel(provider, args.modelId)
      break
    case 'providerApiSaveRouting':
      if (args.routing && typeof args.routing === 'object' && !Array.isArray(args.routing)) {
        saveProviderModelRouting(provider, args.routing)
        showNotice(WEBVIEW_STRINGS[lang].routingSavedMsg)
      }
      break
    case 'providerApiResetRouting':
      resetProviderModelRouting(provider)
      showNotice(WEBVIEW_STRINGS[lang].routingSavedMsg)
      break
    case 'providerApiSetShowCard':
      if (typeof args.show === 'boolean') setProviderShowCard(provider, args.show)
      break
  }
}

export async function handleAppAction(args) {
  const { action } = args
  const reqSessionId = typeof args.sessionId === 'string' ? args.sessionId : ''
  const { lang } = preferences()
  const t = HOST_STRINGS[lang]
  if (action !== 'getState') {
    logActivity('app', 'ui_action', { action, session: shortId(reqSessionId) })
  }
  if (typeof action === 'string' && action.startsWith('providerApi')) {
    try {
      await handleProviderApiAction(args, lang)
    } catch (err) {
      showNotice(err instanceof Error ? err.message : String(err))
    }
    return buildPanelSnapshot({ sessionId: reqSessionId })
  }
  switch (action) {
    case 'getState':
      break
    case 'runDoctor':
      doctorReport = await runDoctorChecks(lang, await liveCodexIds(lang))
      break
    case 'fixDoctor':
      doctorReport = await runDoctorAutoFix(lang, await liveCodexIds(lang))
      if (doctorReport?.fixedSummary) showNotice(doctorReport.fixedSummary)
      break
    case 'checkUpdates':
      updates = await checkAllUpdates(CURRENT_VERSION, true)
      break
    case 'updateCliTool': {
      if (args.tool !== 'codex' && args.tool !== 'claude') throw new Error('Unknown CLI tool')
      const result = await updateCliTool(args.tool)
      if (result.ok) {
        invalidateMetrics()
        updates = await checkAllUpdates(CURRENT_VERSION, true)
      }
      showNotice(result.message)
      break
    }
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
    case 'toggleAccountStrategy':
      showNotice(toggleAccountStrategy(lang).message)
      break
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
      if (!isTokenScope(args.scope)) throw new Error('Invalid token scope')
      tokenScope = args.scope
      savePreference('tokenScope', args.scope)
      break
    case 'setLanguage':
      if (!isSupportedLang(args.lang)) throw new Error('Invalid language')
      savePreference('lang', args.lang)
      notice = ''
      break
    case 'setReservePercent': {
      const nextPct = setReservePercentConfig(Number(args.reservePercent))
      showNotice(lang === 'vi' ? `Đã đặt ngưỡng giữ lại hạn mức 5h: ${nextPct}%.` : `Updated 5h quota reserve to ${nextPct}%.`)
      break
    }
    case 'cancelRunningTask': {
      const runId = typeof args.runId === 'string' ? args.runId : ''
      if (runId) {
        const res = cancelRunningTaskById(runId)
        if (res.ok) {
          showNotice(lang === 'vi' ? 'Đã dừng lệnh đang chạy.' : 'Stopped running task.')
        }
      }
      break
    }
    case 'reorderCodexAccounts':
    case 'reorderClaudeAccounts':
    case 'setCardOrder':
      if (!isStringArray(args.order)) throw new Error('Expected an array of string IDs')
      if (action === 'setCardOrder') {
        writeUiPrefs({ cardOrder: args.order, orderUpdatedAt: Date.now() })
      } else {
        const reorder = action === 'reorderCodexAccounts' ? reorderCodexAccounts : reorderClaudeAccounts
        if (!reorder(args.order).ok) throw new Error('Could not save account order')
      }
      break
    case 'setMinimalMode':
      savePreference('minimalMode', Boolean(args.enabled))
      break
    case 'setCompact':
      if (!['codex', 'agy', 'claude'].includes(args.card) || typeof args.compact !== 'boolean') throw new Error('Invalid card preference')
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
        invalidateMetrics()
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
      if (targetId) {
        const removed = removeCodexAccount(targetId)
        if (removed.ok) {
          clearAccountHealthEntry(`codex:${targetId}`)
          invalidateMetrics()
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
          setActiveCliProvider('codex')
          const sid = reqSessionId || selectedSessionId
          if (readAccountStrategy() === 'smart' && sid) {
            pinSessionAccount(sid, targetId)
            pinSessionProvider(sid, 'codex')
          }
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
        if (!acc) break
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
        if (!acc) break
        authBusy = 'logout'
        authAccountId = acc.id
        showNotice(t.noticeLoggingOut)
        await runCodexLogout(lang, acc.codexHome).then(finishAuth)
      }
      break
    case 'codexResetQuota':
      if (!resetBusy) {
        const acc = findAccountHome(typeof args.accountId === 'string' ? args.accountId : '')
        if (!acc) break
        resetBusy = true
        resetAccountId = acc.id
        try {
          const res = await runCodexResetQuota(bin, lang, acc.codexHome)
          logActivity('app', 'reset_quota', { ok: res.ok, outcome: res.outcome || '', account: acc.id })
          invalidateMetrics()
          showNotice(res.message)
          return await buildPanelSnapshot({ refresh: true, sessionId: reqSessionId })
        } finally {
          resetBusy = false
          resetAccountId = ''
        }
      }
      break
    case 'testBeeApiSettings': {
      const { result, catalog } = await testBeeApiConnection({
        baseUrl: typeof args.baseUrl === 'string' ? args.baseUrl : undefined,
        apiKey: typeof args.apiKey === 'string' ? args.apiKey : undefined,
      })
      lastBeeTestResult = result
      if (catalog.length > 0) cachedBeeCatalog = catalog
      break
    }
    case 'saveBeeApiSettings': {
      const res = updateBeeApiSettings({
        baseUrl: typeof args.baseUrl === 'string' ? args.baseUrl : undefined,
        apiKey: typeof args.apiKey === 'string' ? args.apiKey : undefined,
        mode: typeof args.mode === 'string' ? args.mode : undefined,
      })
      lastBeeTestResult = undefined
      expiresAt = 0
      if (!res.ok) {
        showNotice(res.error || (lang === 'vi' ? 'Không lưu được cấu hình Bee Platform.' : 'Failed to save Bee Platform settings.'))
        break
      }
      if (res.config.apiKey) {
        const [acct, catalog] = await Promise.all([
          fetchBeeAccountInfo(res.config),
          fetchBeeCatalogModels(res.config),
        ])
        if (catalog.length > 0) cachedBeeCatalog = catalog
        if (acct?.error) {
          showNotice(lang === 'vi' ? `Đã lưu, nhưng kiểm tra key lỗi: ${acct.error}` : `Saved, but key verification failed: ${acct.error}`)
        } else if (typeof acct?.totalVND === 'number') {
          showNotice(lang === 'vi'
            ? `Đã kết nối Bee Platform · Số dư: ${Math.round(acct.totalVND).toLocaleString('vi-VN')}₫`
            : `Connected to Bee Platform · Balance: ${Math.round(acct.totalVND).toLocaleString('vi-VN')}₫`)
        } else {
          showNotice(lang === 'vi' ? 'Đã lưu cấu hình Bee Platform API.' : 'Saved Bee Platform API settings.')
        }
      } else {
        showNotice(lang === 'vi' ? 'Đã lưu cấu hình Bee Platform.' : 'Saved Bee Platform settings.')
      }
      return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId })
    }
    case 'clearBeeApiKey':
      clearBeeApiKey()
      cachedBeeCatalog = []
      lastBeeTestResult = undefined
      expiresAt = 0
      showNotice(lang === 'vi' ? 'Đã xoá API Key Bee Platform.' : 'Cleared Bee Platform API key.')
      return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId })
    case 'setBeeApiMode': {
      const m = args.mode
      if (m === 'off' || m === 'fallback' || m === 'primary') {
        setBeeApiMode(m)
        const labels = lang === 'vi'
          ? { off: 'Tắt', fallback: 'Dự phòng khi hết quota CLI', primary: 'Ưu tiên Bee Platform' }
          : { off: 'Off', fallback: 'Fallback when CLI quota is low', primary: 'Bee Platform Primary' }
        showNotice(lang === 'vi' ? `Bee Platform: ${labels[m]}.` : `Bee Platform: ${labels[m]}.`)
      }
      break
    }
    case 'setBeeShowCard':
      setBeeShowCard(Boolean(args.show))
      break
    case 'addClaudeAccount': {
      const hidden = !readClaudeCliConfig().showCard
      if (hidden) setClaudeShowCard(true)
      if (hidden && readClaudeAccountsStore().accounts.length > 0) {
        invalidateMetrics()
        showNotice(lang === 'vi' ? 'Đã hiện lại thẻ Claude CLI.' : 'Shown Claude CLI cards.')
        return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId })
      }
      const added = addClaudeAccount()
      if (added.ok && added.account) {
        invalidateMetrics()
        const acc = added.account
        const loginRes = await startClaudeLogin(acc.configDir, acc.id)
        showNotice(loginRes.ok
          ? (lang === 'vi' ? `Đã thêm ${acc.label} — đang mở đăng nhập Claude...` : `Added ${acc.label} — opening Claude login...`)
          : loginRes.message)
        return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId })
      } else showNotice(lang === 'vi' ? 'Đã đạt giới hạn tối đa 10 tài khoản Claude.' : 'Maximum number of Claude accounts reached.')
      break
    }
    case 'removeClaudeAccount':
      if (removeClaudeAccount(args.accountId).ok) invalidateMetrics()
      break
    case 'selectClaudeAccount': {
      const result = setActiveClaudeAccount(args.accountId)
      if (result.ok) {
        setActiveCliProvider('claude')
        const sid = reqSessionId || selectedSessionId
        if (readAccountStrategy() === 'smart' && sid) {
          pinClaudeSessionAccount(sid, args.accountId)
          pinSessionProvider(sid, 'claude')
        }
      }
      break
    }
    case 'toggleClaudeAccountLock':
      toggleClaudeAccountLock(args.accountId)
      break
    case 'claudeLogin':
    case 'claudeLogout': {
      const store = readClaudeAccountsStore()
      const id = args.accountId ?? activeClaudeAccountId(store, readAccountStrategy(), sessionsAndSelection(reqSessionId).activeId)
      const account = store.accounts.find(a => a.id === id)
      if (!account) {
        showNotice('Claude account not found.')
        break
      }
      const result = await (action === 'claudeLogin'
        ? startClaudeLogin(account.configDir, account.id)
        : runClaudeLogout(account.configDir, account.id))
      if (result.ok) invalidateMetrics()
      const snapshot = await buildPanelSnapshot({ sessionId: reqSessionId })
      showNotice(result.message)
      return { ...snapshot, notice: result.message }
    }
    case 'setClaudeCliMode':
      if (args.mode === 'off' || args.mode === 'on' || args.mode === 'fallback' || args.mode === 'primary') setClaudeCliMode(args.mode)
      break
    case 'setClaudeShowCard':
      if (typeof args.show === 'boolean') setClaudeShowCard(args.show)
      break
    case 'saveClaudeRouting':
      if (args.routing && typeof args.routing === 'object' && !Array.isArray(args.routing)) {
        saveClaudeModelRouting(args.routing)
        showNotice(WEBVIEW_STRINGS[lang].routingSavedMsg)
      }
      break
    case 'resetClaudeRouting':
      resetClaudeModelRouting()
      showNotice(WEBVIEW_STRINGS[lang].routingSavedMsg)
      break
    case 'saveCodexRouting':
      if (args.routing && typeof args.routing === 'object') {
        saveCodexModelRouting(args.routing)
        showNotice(lang === 'vi' ? 'Đã lưu cấu hình điều phối model Codex.' : 'Saved Codex model routing.')
      }
      break
    case 'resetCodexRouting':
      resetCodexModelRouting()
      showNotice(lang === 'vi' ? 'Đã đặt lại model Codex về mặc định.' : 'Reset Codex model routing to defaults.')
      break
    case 'saveBeeRouting':
      if (args.routing && typeof args.routing === 'object') {
        saveBeeModelRouting(args.routing)
        showNotice(lang === 'vi' ? 'Đã lưu cấu hình điều phối model Beeknoee API.' : 'Saved Beeknoee API model routing.')
      }
      break
    case 'resetBeeRouting':
      resetBeeModelRouting()
      showNotice(lang === 'vi' ? 'Đã đặt lại điều phối model Beeknoee API về mặc định.' : 'Reset Beeknoee API model routing to defaults.')
      break
    case 'toggleAddon': {
      const addonId = typeof args.addonId === 'string' ? args.addonId : ''
      if (['context7', 'codegraph', 'superpowers', 'frontend-design'].includes(addonId)) {
        const res = await toggleAddon(addonId, Boolean(args.enable))
        expiresAt = 0
        showNotice(res.message)
        return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId })
      }
      break
    }
    case 'uninstallAddon': {
      const addonId = typeof args.addonId === 'string' ? args.addonId : ''
      if (['context7', 'codegraph', 'superpowers', 'frontend-design'].includes(addonId)) {
        const res = await uninstallAddon(addonId)
        expiresAt = 0
        showNotice(res.message)
        return buildPanelSnapshot({ refresh: true, sessionId: reqSessionId })
      }
      break
    }
    case 'addBeeModel': {
      const modelId = typeof args.modelId === 'string' ? args.modelId : ''
      const res = addBeeModel(modelId)
      if (!res.ok) {
        showNotice(res.error || (lang === 'vi' ? 'Model ID không hợp lệ.' : 'Invalid Model ID.'))
      } else {
        showNotice(lang === 'vi' ? `Đã lưu và chọn model ${res.config.activeModel}.` : `Saved and selected model ${res.config.activeModel}.`)
      }
      break
    }
    case 'removeBeeModel': {
      const modelId = typeof args.modelId === 'string' ? args.modelId : ''
      if (modelId) {
        removeBeeModel(modelId)
        showNotice(lang === 'vi' ? `Đã xoá model ${modelId}.` : `Removed model ${modelId}.`)
      }
      break
    }
    case 'selectBeeModel': {
      const modelId = typeof args.modelId === 'string' ? args.modelId : ''
      if (modelId) {
        const next = selectBeeModel(modelId)
        showNotice(lang === 'vi' ? `Đang chọn model Bee API: ${next.activeModel}.` : `Selected Bee API model: ${next.activeModel}.`)
      }
      break
    }
    case 'fetchBeeCatalog': {
      const cfg = readBeeApiConfig()
      const list = await fetchBeeCatalogModels(cfg)
      cachedBeeCatalog = list
      showNotice(list.length > 0
        ? (lang === 'vi' ? `Đã tải ${list.length} model gợi ý từ Bee Platform.` : `Loaded ${list.length} suggested models from Bee Platform.`)
        : (lang === 'vi' ? 'Không tải được danh sách model gợi ý.' : 'Could not load suggested models.'))
      break
    }
    default:
      throw new Error('Unknown Agent Router app action')
  }
  return buildPanelSnapshot({ sessionId: reqSessionId })
}
