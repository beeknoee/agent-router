import * as vscode from 'vscode'
import { FSWatcher, cpSync, existsSync, mkdirSync, readFileSync, watch } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { runDoctorAutoFix, runDoctorChecks, type DoctorReport } from './doctor'
import { HOST_STRINGS, WEBVIEW_STRINGS, Lang, isSupportedLang, resolveLang } from './i18n'
import { readCodexModelCatalog, readCodexModelRouting, readRouterConfig, resetCodexModelRouting, saveCodexModelRouting } from './routing'
import { AddonId, AddonState, readAllAddonsStatus, toggleAddon, uninstallAddon } from './addons'
import {
  addClaudeAccount, clearClaudeAccountCaches, pinClaudeSessionAccount, pinSessionProvider, probeAllClaudeAccounts, readClaudeAccountsStore, readClaudeCliConfig,
  readClaudeSessionAccountId, removeClaudeAccount, reorderClaudeAccounts, resetClaudeModelRouting, runClaudeLogout, saveClaudeModelRouting,
  setActiveClaudeAccount, setActiveCliProvider, setClaudeCliMode, setClaudeShowCard, startClaudeLogin, toggleClaudeAccountLock, toPublicClaudeState,
} from './claude-cli'
import { allowedExternalUrl, toProviderTestResult, type PanelData, type ProviderApiMessage } from './ui/types'
import type { Provider } from './provider-apis'
import {
  addProviderModel, clearProviderApiKey, fetchProviderCatalogModels, readProviderApiConfig, removeProviderModel,
  resetProviderModelRouting, saveProviderModelRouting, selectProviderModel, setProviderApiMode, setProviderShowCard,
  testProviderApiConnection, toPublicProviderApiState, updateProviderApiSettings,
} from './provider-apis'
import {
  BeeAccountInfo,
  BeeTestResult,
  addBeeModel,
  clearBeeApiKey,
  fetchBeeAccountInfo,
  fetchBeeCatalogModels,
  readBeeApiConfig,
  removeBeeModel,
  resetBeeModelRouting,
  saveBeeModelRouting,
  selectBeeModel,
  setBeeApiMode,
  setBeeShowCard,
  testBeeApiConnection,
  toPublicBeeState,
  updateBeeApiSettings,
} from './bee-api'
import { logActivity, shortId } from './logger'
import {
  AgyLimits,
  CodexAccountInfo,
  CodexAccountSlot,
  CodexCliStatus,
  LoginHandle,
  checkAntigravityLimits,
  clearAccountHealthEntry,
  probeAllCodexAccounts,
  readPanelLedger,
  runCodexLogout,
  runCodexResetQuota,
  startCodexLogin,
} from './metrics'
import {
  CodexLimits,
  DATA_DIR,
  OffState,
  RecentSession,
  RunningTask,
  addCodexAccount,
  applyGuardMulti,
  cancelRunningTaskById,
  clampReservePercent,
  isStringArray,
  isTokenScope,
  leftPct,
  pinSessionAccount,
  readAccountStrategy,
  readCodexAccountsStore,
  readGuardOn,
  readOffState,
  readPriorityDefault,
  readPriorityMode,
  readPriorityOverride,
  readRecentSessions,
  readReservePercentConfig,
  readRunningTasks,
  readSessionAccountId,
  readUiPrefs,
  readWriteDefault,
  readWriteMode,
  readWriteOverride,
  removeCodexAccount,
  reorderCodexAccounts,
  saveRouterConfig,
  setActiveCodexAccount,
  setReservePercentConfig,
  toggleAccountStrategy,
  toggleCodexAccountLock,
  toggleGuard,
  toggleOff,
  togglePriority,
  togglePriorityDefault,
  toggleWrite,
  toggleWriteDefault,
  writeUiPrefs,
} from './state'
import { PanelSnapshot, renderWebviewHtml } from './webview'
import { checkAllUpdates, updateCliTool, UpdatesSnapshot } from './updates'

function activeClaudeAccountId(store: ReturnType<typeof readClaudeAccountsStore>, strategy: ReturnType<typeof readAccountStrategy>, sessionId: string) {
  const pin = strategy === 'smart' && sessionId ? readClaudeSessionAccountId(sessionId) : ''
  return store.accounts.find(account => account.id === pin && !account.locked)?.id ?? store.activeId
}

class CodexRouterController implements vscode.WebviewViewProvider, vscode.Disposable {
  public static readonly viewId = 'codex-router.panel'

  private view?: vscode.WebviewView
  private statusBar: vscode.StatusBarItem
  private fastTimer?: NodeJS.Timeout
  private slowTimer?: NodeJS.Timeout
  private localTimer?: NodeJS.Timeout
  private dataWatcher?: FSWatcher
  private watchDebounce?: NodeJS.Timeout

  private codexStatus: CodexCliStatus = 'unknown'
  private claudeProbe?: Awaited<ReturnType<typeof probeAllClaudeAccounts>>
  private claudeProbeRequest?: ReturnType<typeof probeAllClaudeAccounts>
  private beeAccount?: BeeAccountInfo
  private beeCatalog: string[] = []
  private beeTestResult?: BeeTestResult
  private cachedProviderCatalog: Record<Provider, string[]> = { openai: [], claude: [] }
  private lastProviderTestResult: Partial<Record<Provider, BeeTestResult>> = {}
  private providerRequest = { openai: 0, claude: 0 }
  private addons: AddonState[] = []
  private codexAccount: CodexAccountInfo = {}
  private codexLimits: CodexLimits = { at: 0, plan: '' }
  private codexAccounts: CodexAccountSlot[] = []
  private activeAccountId = 'default'
  private agyLimits: AgyLimits = { at: 0, buckets: [] }
  private sessions: RecentSession[] = []
  private running: RunningTask[] = []
  private selectedSessionId = ''
  private lastSeenActiveId = ''
  private lastSeenActiveAt = 0
  private tokenScope: PanelSnapshot['tokenScope']
  private updates?: UpdatesSnapshot
  private doctorReport?: DoctorReport
  private authBusy: 'idle' | 'login' | 'logout' = 'idle'
  private authAccountId = ''
  private resetBusy = false
  private resetAccountId = ''
  private refreshing = false
  private loginUrl = ''
  private loginHandle?: LoginHandle
  private lastNotice = ''
  private noticeTimer?: NodeJS.Timeout

  private readonly pluginBinDir: string

  constructor(private readonly context: vscode.ExtensionContext) {
    const prefs = readUiPrefs()
    this.tokenScope = prefs.tokenScope ?? context.globalState.get<PanelSnapshot['tokenScope']>('tokenScope', 'session')
    this.pluginBinDir = join(context.extensionPath, 'plugins', 'codex-router', 'bin')
    this.statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 95)
    this.statusBar.command = 'codex-router.openPanel'
    this.statusBar.text = 'Agent Router'
    this.statusBar.tooltip = HOST_STRINGS[this.getLang(prefs)].statusTooltipInit
    this.statusBar.show()

    this.syncConfig()
    this.startDataWatcher()
    void this.refreshAll()

    this.localTimer = setInterval(() => {
      this.pollLocalActivity()
    }, 2000)

    this.fastTimer = setInterval(() => {
      void this.refreshFast()
    }, 15000)

    this.slowTimer = setInterval(() => {
      void this.refreshSlow()
    }, 60000)
  }

  private getLang(prefs = readUiPrefs()): Lang {
    if (isSupportedLang(prefs.lang)) return prefs.lang
    const cfg = vscode.workspace.getConfiguration('codexRouter')
    return resolveLang(cfg.get<string>('language', 'auto'), vscode.env.language)
  }

  private getReservePercent(): number {
    return readReservePercentConfig()
  }

  public syncConfig(change?: vscode.ConfigurationChangeEvent): void {
    const cfg = vscode.workspace.getConfiguration('codexRouter')
    const stored = readRouterConfig()
    let dirty = false
    if (change?.affectsConfiguration('codexRouter.language')) {
      writeUiPrefs({ lang: cfg.get<string>('language', 'auto') })
    }
    const hasReserve = typeof stored.reserve_percent === 'number' && Number.isFinite(stored.reserve_percent)
    if ((!change && !hasReserve) || change?.affectsConfiguration('codexRouter.reservePercent')) {
      const reserve = clampReservePercent(cfg.get<number>('reservePercent', 30))
      dirty = stored.reserve_percent !== reserve
      stored.reserve_percent = reserve
    }
    for (const tier of ['easy', 'medium', 'hard']) {
      for (const field of ['Model', 'Effort']) {
        const setting = tier + field
        const key = tier + '_' + field.toLowerCase()
        const value = cfg.get<string>(setting)?.trim()
        if (value && stored[key] !== value) {
          stored[key] = value
          dirty = true
        } else if (!value && key in stored && change?.affectsConfiguration('codexRouter.' + setting)) {
          delete stored[key]
          dirty = true
        }
      }
    }
    if (dirty) saveRouterConfig(stored)
  }

  private showNotice(msg: string): void {
    this.lastNotice = msg
    if (this.noticeTimer) clearTimeout(this.noticeTimer)
    this.noticeTimer = setTimeout(() => {
      this.lastNotice = ''
      this.pushState()
    }, 6000)
  }

  private startDataWatcher(): void {
    try {
      mkdirSync(DATA_DIR, { recursive: true })
      this.dataWatcher = watch(DATA_DIR, () => {
        if (this.watchDebounce) clearTimeout(this.watchDebounce)
        this.watchDebounce = setTimeout(() => {
          this.refreshRealtimeLocal()
        }, 120)
      })
    } catch {
      // non-fatal; polling timer still works
    }
  }

  private matchesCurrentWorkspace(s: RecentSession): boolean {
    const folders = vscode.workspace.workspaceFolders
    if (!folders || folders.length === 0) return true
    const roots = folders.map((f) => f.uri.fsPath.replace(/[\\/]+$/, '').toLowerCase())
    return s.workspacePaths.some((p) => {
      const n = p.replace(/[\\/]+$/, '').toLowerCase()
      return roots.some((r) => n === r || n.startsWith(r + '\\') || n.startsWith(r + '/'))
    })
  }

  private syncSelectedSession(): void {
    // Prefer the most recently active conversation in THIS IDE window's workspace, falling back to global newest.
    const newest = this.sessions.find((s) => this.matchesCurrentWorkspace(s)) ?? this.sessions[0]
    const newestId = newest?.conversationId ?? ''
    const newestAt = newest?.updatedAt ?? 0
    if (!this.selectedSessionId || !this.sessions.some((s) => s.conversationId === this.selectedSessionId)) {
      this.selectedSessionId = newestId
      this.lastSeenActiveId = newestId
      this.lastSeenActiveAt = newestAt
      return
    }
    // Auto-follow whenever a new user turn starts in this workspace (invocationNum === 0)
    if (newestId && (newestId !== this.lastSeenActiveId || newestAt > this.lastSeenActiveAt)) {
      this.selectedSessionId = newestId
      this.lastSeenActiveId = newestId
      this.lastSeenActiveAt = newestAt
    }
  }

  private pollLocalActivity(): void {
    const nextSessions = readRecentSessions()
    const nextRunning = readRunningTasks()
    const prevTop = this.sessions[0]
    const nextTop = nextSessions[0]
    const changed =
      nextSessions.length !== this.sessions.length ||
      prevTop?.conversationId !== nextTop?.conversationId ||
      prevTop?.updatedAt !== nextTop?.updatedAt ||
      prevTop?.title !== nextTop?.title ||
      nextRunning.length !== this.running.length
    if (!changed) return
    this.sessions = nextSessions
    this.running = nextRunning
    this.syncSelectedSession()
    this.updateStatusBar()
    this.pushState()
  }

  private refreshRealtimeLocal(): void {
    this.sessions = readRecentSessions()
    this.running = readRunningTasks()
    this.syncSelectedSession()
    this.updateStatusBar()
    this.pushState()
  }

  private applyAccountsProbe(res: { activeId: string; slots: CodexAccountSlot[] }): void {
    // A probe that started before a removal still reports the removed account.
    const live = readCodexAccountsStore().accounts
    const slots = res.slots.filter((s) => live.some((a) => a.id === s.id))
    this.activeAccountId = res.activeId
    this.codexAccounts = slots
    const activeSlot = slots.find((s) => s.isActive) || slots[0]
    this.codexStatus = slots.some((s) => s.status === 'ok')
      ? 'ok'
      : (activeSlot?.status || 'unknown')
    this.codexAccount = activeSlot?.account || {}
    this.codexLimits = activeSlot?.limits || { at: 0, plan: '' }
    const signedInLimits = slots.filter((s) => s.status === 'ok' && !s.locked).map((s) => s.limits)
    applyGuardMulti(signedInLimits.length || !live.length ? signedInLimits : [this.codexLimits], this.getReservePercent())
  }

  // Undefined for a removed account, so its actions never reach another account or ~/.codex.
  private findAccountHome(accountId?: string): { id: string; label: string; codexHome?: string } | undefined {
    const store = readCodexAccountsStore()
    const found = store.accounts.find((a) => a.id === (accountId || store.activeId))
    return found && { id: found.id, label: found.label, codexHome: found.codexHome || undefined }
  }

  public async refreshFast(): Promise<void> {
    this.sessions = readRecentSessions()
    this.running = readRunningTasks()
    this.syncSelectedSession()
    const probed = await probeAllCodexAccounts(this.pluginBinDir, false)
    this.applyAccountsProbe(probed)
    this.updateStatusBar()
    this.pushState()
  }

  private async refreshClaudeProbe(force = false): Promise<void> {
    const request = this.claudeProbeRequest = probeAllClaudeAccounts(force)
    const probe = await request
    if (this.claudeProbeRequest === request) this.claudeProbe = probe
  }

  public async refreshSlow(force = false): Promise<void> {
    void this.refreshUpdates(false)
    const lang = this.getLang()
    const beeCfg = readBeeApiConfig()
    const [probed, agy, beeAcct, addonsList] = await Promise.all([
      probeAllCodexAccounts(this.pluginBinDir, true),
      checkAntigravityLimits(lang),
      fetchBeeAccountInfo(beeCfg),
      readAllAddonsStatus(),
      this.refreshClaudeProbe(force),
    ])
    this.applyAccountsProbe(probed)
    this.agyLimits = agy
    this.beeAccount = beeAcct
    this.addons = addonsList
    this.updateStatusBar()
    this.pushState()
  }

  public async refreshAll(force = false): Promise<void> {
    await Promise.all([this.refreshFast(), this.refreshSlow(force)])
  }

  private async refreshUpdates(force: boolean): Promise<void> {
    this.updates = await checkAllUpdates(this.context.extension.packageJSON.version, force)
    this.pushState()
  }

  private updateStatusBar(): void {
    const t = HOST_STRINGS[this.getLang()]
    const off: OffState = readOffState()
    const now = Date.now()
    const pct5h = this.codexLimits.p ? leftPct(this.codexLimits.p, now) : null

    let text = pct5h !== null ? `Codex 5h ${pct5h}%` : 'Agent Router'
    if (this.running.length > 0) {
      text = t.statusRunning(this.running.length)
    } else if (off === 'disabled') {
      text = t.statusDisabled
    } else if (off === 'auto') {
      text = pct5h !== null ? t.statusPausedPct(pct5h) : t.statusPaused
    }

    if (this.codexStatus === 'missing') {
      text += t.statusMissing
    } else if (this.codexStatus === 'login') {
      text += t.statusLogin
    }

    this.statusBar.text = text

    const lines: string[] = [t.tooltipTitle]
    if (off === 'disabled') lines.push(t.tooltipStateOff)
    else if (off === 'auto') lines.push(t.tooltipStateAuto(this.getReservePercent()))
    else lines.push(t.tooltipStateOn)
    if (pct5h !== null) lines.push(t.tooltipCodex5h(pct5h))
    if (this.codexLimits.s) lines.push(t.tooltipCodexWeek(leftPct(this.codexLimits.s, now)))
    if (this.selectedSessionId) {
      lines.push(t.tooltipMode(readWriteMode(this.selectedSessionId)))
      if (readPriorityMode(this.selectedSessionId)) lines.push(t.tooltipPriorityOn)
    }
    this.statusBar.tooltip = lines.join('\n')
  }

  private buildSnapshot(): PanelSnapshot & PanelData {
    const prefs = readUiPrefs()
    this.tokenScope = prefs.tokenScope ?? this.tokenScope
    const offState = readOffState()
    const guardOn = readGuardOn()
    const sessionId = this.selectedSessionId
    const live = readCodexAccountsStore()
    const codexRouting = readCodexModelRouting()
    const activeCodexHome = live.accounts.find(a => a.id === live.activeId)?.codexHome
    const accountStrategy = readAccountStrategy()
    const claudeStore = readClaudeAccountsStore()
    const claudeId = activeClaudeAccountId(claudeStore, accountStrategy, sessionId)
    const slots = claudeStore.accounts.map(account => {
      const probe = this.claudeProbe?.slots.find(slot => slot.id === account.id)
      return { ...account, status: probe?.status ?? 'unknown', account: probe?.account, limits: probe?.limits, healthError: probe?.healthError,
        isDefault: account.id === 'default', isActive: account.id === claudeId && !account.locked, locked: !!account.locked }
    })
    const activeProbe = slots.find(slot => slot.id === claudeId)
    const lockMap = new Map(live.accounts.map((a) => [a.id, Boolean(a.locked)]))
    const sessionPinnedId = accountStrategy === 'smart' && sessionId ? readSessionAccountId(sessionId) : ''
    const effectiveActiveAccountId = (sessionPinnedId && lockMap.has(sessionPinnedId) && !lockMap.get(sessionPinnedId))
      ? sessionPinnedId
      : live.activeId
    return {
      lang: this.getLang(prefs),
      minimalMode: prefs.minimalMode ?? this.context.globalState.get<boolean>('minimalMode', false),
      cardOrder: prefs.cardOrder ?? this.context.globalState.get<string[]>('cardOrder'),
      // A stale "missing" would hide the button that adds the first account back.
      codexStatus: live.accounts.length ? this.codexStatus : 'unknown',
      claudeCli: toPublicClaudeState(readClaudeCliConfig(), activeProbe, { activeId: claudeId, slots }),
      claudeCompact: prefs.claudeCompact ?? this.context.globalState.get('claudeCompact', false),
      codexCompact: prefs.codexCompact ?? this.context.globalState.get('codexCompact', false),
      codexCompactMap: prefs.codexCompactMap ?? this.context.globalState.get<Record<string, boolean>>('codexCompactMap'),
      agyCompact: prefs.agyCompact ?? this.context.globalState.get('agyCompact', false),
      codexAccount: this.codexAccount,
      refreshing: this.refreshing,
      offState,
      accountStrategy,
      guardOn,
      reservePercent: this.getReservePercent(),
      selectedSessionId: sessionId,
      sessions: this.sessions,
      priorityOn: readPriorityMode(sessionId),
      priorityDefault: readPriorityDefault(),
      priorityInherited: readPriorityOverride(sessionId) === null,
      writeOn: readWriteMode(sessionId),
      writeDefault: readWriteDefault(),
      writeInherited: readWriteOverride(sessionId) === null,
      codexLimits: this.codexLimits,
      codexAccounts: live.accounts.map((account): CodexAccountSlot => {
        // Include accounts that are not probed yet: an empty list tells the UI there are none.
        const slot = this.codexAccounts.find(s => s.id === account.id) ?? {
          id: account.id, codexHome: account.codexHome, isDefault: account.id === 'default', status: 'unknown' as const,
          account: account.lastEmail ? { email: account.lastEmail } : {}, limits: { at: 0, plan: '' },
        }
        const locked = Boolean(account.locked)
        return { ...slot, label: account.label, locked, isActive: account.id === effectiveActiveAccountId && !locked }
      }),
      activeAccountId: effectiveActiveAccountId,
      codexRouting,
      codexModels: readCodexModelCatalog(activeCodexHome, codexRouting),
      agyLimits: this.agyLimits,
      beeApi: toPublicBeeState(readBeeApiConfig(), this.beeAccount, this.beeCatalog),
      beeTestResult: this.beeTestResult,
      openaiApi: toPublicProviderApiState('openai', readProviderApiConfig('openai'), this.cachedProviderCatalog.openai),
      openaiTestResult: this.lastProviderTestResult.openai,
      claudeApi: toPublicProviderApiState('claude', readProviderApiConfig('claude'), this.cachedProviderCatalog.claude),
      claudeTestResult: this.lastProviderTestResult.claude,
      addons: this.addons,
      tokenScope: this.tokenScope,
      updates: this.updates,
      doctorReport: this.doctorReport,
      ...readPanelLedger(sessionId, effectiveActiveAccountId, this.tokenScope),
      running: this.running,
      authBusy: this.authBusy,
      authAccountId: this.authAccountId,
      resetBusy: this.resetBusy,
      resetAccountId: this.resetAccountId,
      loginUrl: this.loginUrl,
      notice: this.lastNotice || undefined,
      updatedAt: Date.now(),
    }
  }

  private pushState(): void {
    if (!this.view) return
    void this.view.webview.postMessage({ type: 'state', payload: this.buildSnapshot() })
  }

  private updateRouting(update: () => void, lang: Lang): void {
    try {
      update()
      this.showNotice(WEBVIEW_STRINGS[lang].routingSavedMsg)
    } catch (err) {
      this.showNotice(err instanceof Error ? err.message : String(err))
    }
    this.pushState()
  }

  private async handleProviderApiMessage(msg: ProviderApiMessage, lang: Lang): Promise<void> {
    const { provider } = msg
    if (provider !== 'openai' && provider !== 'claude') return

    switch (msg.type) {
      case 'providerApiSetMode':
        setProviderApiMode(provider, msg.mode)
        break
      case 'providerApiUpdateSettings': {
        const result = updateProviderApiSettings(provider, { apiKey: msg.apiKey, showCard: msg.showCard })
        if (!result.ok) {
          if (result.error) this.showNotice(result.error)
        } else if (typeof msg.apiKey === 'string' && msg.apiKey.trim()) {
          this.providerRequest[provider]++
          this.cachedProviderCatalog[provider] = []
          this.lastProviderTestResult[provider] = undefined
        }
        break
      }
      case 'providerApiClearKey':
        clearProviderApiKey(provider)
        this.providerRequest[provider]++
        this.cachedProviderCatalog[provider] = []
        this.lastProviderTestResult[provider] = undefined
        break
      case 'providerApiTest': {
        const request = ++this.providerRequest[provider]
        const result = await testProviderApiConnection(provider, msg.apiKey)
        if (request !== this.providerRequest[provider]) return
        this.lastProviderTestResult[provider] = toProviderTestResult(provider, result)
        if (result.ok && result.models) this.cachedProviderCatalog[provider] = result.models
        break
      }
      case 'providerApiFetchCatalog': {
        const request = ++this.providerRequest[provider]
        const models = await fetchProviderCatalogModels(provider, msg.apiKey)
        if (request === this.providerRequest[provider]) this.cachedProviderCatalog[provider] = models
        break
      }
      case 'providerApiAddModel': {
        const result = addProviderModel(provider, msg.modelId)
        if (!result.ok && result.error) this.showNotice(result.error)
        break
      }
      case 'providerApiRemoveModel':
        removeProviderModel(provider, msg.modelId)
        break
      case 'providerApiSelectModel':
        selectProviderModel(provider, msg.modelId)
        break
      case 'providerApiSaveRouting':
        if (msg.routing && typeof msg.routing === 'object' && !Array.isArray(msg.routing)) {
          saveProviderModelRouting(provider, msg.routing)
          this.showNotice(WEBVIEW_STRINGS[lang].routingSavedMsg)
        }
        break
      case 'providerApiResetRouting':
        resetProviderModelRouting(provider)
        this.showNotice(WEBVIEW_STRINGS[lang].routingSavedMsg)
        break
      case 'providerApiSetShowCard':
        if (typeof msg.show === 'boolean') setProviderShowCard(provider, msg.show)
        break
    }
  }

  public resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView
    const mediaRoot = vscode.Uri.file(join(this.context.extensionPath, 'media'))
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [mediaRoot],
    }
    const codexLogoUri = webviewView.webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'codex-logo.svg')).toString()
    const agyLogoUri = webviewView.webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'antigravity-logo.svg')).toString()
    webviewView.webview.html = renderWebviewHtml({
      cspSource: webviewView.webview.cspSource,
      codexLogoUri,
      agyLogoUri,
    })

    webviewView.onDidDispose(() => {
      if (this.view === webviewView) this.view = undefined
    })

    webviewView.webview.onDidReceiveMessage(async (msg) => {
      if (!msg || typeof msg.type !== 'string') return
      const reserve = this.getReservePercent()
      const lang = this.getLang()
      const t = HOST_STRINGS[lang]

      if (msg.type.startsWith('providerApi')) {
        try {
          await this.handleProviderApiMessage(msg, lang)
        } catch (err) {
          this.showNotice(err instanceof Error ? err.message : String(err))
        }
        this.pushState()
        return
      }

      switch (msg.type) {
        case 'runDoctor':
        case 'fixDoctor': {
          const liveIds = this.codexAccounts.filter(slot => slot.limits.live).map(slot => slot.id)
          this.doctorReport = await (msg.type === 'fixDoctor' ? runDoctorAutoFix(lang, liveIds) : runDoctorChecks(lang, liveIds))
          if (this.doctorReport.fixedSummary) this.showNotice(this.doctorReport.fixedSummary)
          this.pushState()
          break
        }
        case 'ready':
          this.pushState()
          void this.refreshFast()
          break
        case 'setLanguage':
          if (isSupportedLang(msg.lang)) {
            writeUiPrefs({ lang: msg.lang })
            await vscode.workspace.getConfiguration('codexRouter').update('language', msg.lang, vscode.ConfigurationTarget.Global)
            this.updateStatusBar()
            this.pushState()
          }
          break
        case 'setReservePercent': {
          const nextPct = setReservePercentConfig(Number(msg.reservePercent))
          await vscode.workspace.getConfiguration('codexRouter').update('reservePercent', nextPct, vscode.ConfigurationTarget.Global)
          this.showNotice(lang === 'vi' ? `Đã đặt ngưỡng giữ lại hạn mức 5h: ${nextPct}%.` : `Updated 5h quota reserve to ${nextPct}%.`)
          this.updateStatusBar()
          this.pushState()
          break
        }
        case 'cancelRunningTask': {
          const runId = typeof msg.runId === 'string' ? msg.runId : ''
          if (runId) {
            const res = cancelRunningTaskById(runId)
            if (res.ok) {
              this.showNotice(lang === 'vi' ? 'Đã dừng lệnh đang chạy.' : 'Stopped running task.')
              this.refreshRealtimeLocal()
            }
          }
          break
        }
        case 'openExternalUrl': {
          const url = allowedExternalUrl(msg.url)
          if (url) {
            await vscode.env.openExternal(vscode.Uri.parse(url))
          }
          break
        }
        case 'setBeeShowCard': {
          setBeeShowCard(Boolean(msg.show))
          this.pushState()
          break
        }
        case 'toggleAddon': {
          const addonId = msg.addonId as AddonId
          if (['context7', 'codegraph', 'superpowers', 'frontend-design'].includes(addonId)) {
            const res = await toggleAddon(addonId, Boolean(msg.enable))
            this.addons = await readAllAddonsStatus()
            this.showNotice(res.message)
            this.pushState()
          }
          break
        }
        case 'uninstallAddon': {
          const addonId = msg.addonId as AddonId
          if (['context7', 'codegraph', 'superpowers', 'frontend-design'].includes(addonId)) {
            const res = await uninstallAddon(addonId)
            this.addons = await readAllAddonsStatus()
            this.showNotice(res.message)
            this.pushState()
          }
          break
        }
        case 'refresh':
          this.refreshing = true
          this.showNotice(t.noticeRefreshing)
          this.pushState()
          try {
            await this.refreshAll(true)
          } finally {
            this.refreshing = false
          }
          this.showNotice(t.noticeRefreshed)
          this.pushState()
          break
        case 'selectSession':
          if (typeof msg.sessionId === 'string' && this.sessions.some((s) => s.conversationId === msg.sessionId)) {
            this.selectedSessionId = msg.sessionId
            logActivity('ext', 'select_session', { session: shortId(msg.sessionId) })
            this.updateStatusBar()
            this.pushState()
          }
          break
        case 'checkUpdates':
          await this.refreshUpdates(true)
          break
        case 'updateCliTool': {
          if (msg.tool !== 'codex' && msg.tool !== 'claude') break
          const result = await updateCliTool(msg.tool)
          if (result.ok) await Promise.all([this.refreshUpdates(true), this.refreshAll()])
          this.showNotice(result.message)
          this.pushState()
          break
        }
        case 'setScope':
          if (isTokenScope(msg.scope)) {
            this.tokenScope = msg.scope
            writeUiPrefs({ tokenScope: this.tokenScope })
            this.pushState()
          }
          break
        case 'toggleOff': {
          const r = toggleOff(this.codexLimits, reserve, lang)
          this.showNotice(r.message)
          this.updateStatusBar()
          this.pushState()
          break
        }
        case 'toggleGuard': {
          const r = toggleGuard(this.codexLimits, reserve, lang)
          this.showNotice(r.message)
          this.updateStatusBar()
          this.pushState()
          break
        }
        case 'toggleAccountStrategy': {
          const r = toggleAccountStrategy(lang)
          this.showNotice(r.message)
          this.pushState()
          break
        }
        case 'togglePriorityDefault': {
          const r = togglePriorityDefault(lang)
          this.showNotice(r.message)
          this.updateStatusBar()
          this.pushState()
          break
        }
        case 'toggleWriteDefault': {
          const r = toggleWriteDefault(lang)
          this.showNotice(r.message)
          this.updateStatusBar()
          this.pushState()
          break
        }
        case 'toggleWrite':
        case 'togglePriority': {
          const sessionId = typeof msg.sessionId === 'string' && msg.sessionId ? msg.sessionId : this.selectedSessionId
          if (!this.sessions.some((s) => s.conversationId === sessionId)) {
            this.showNotice(t.noticeInvalidSession)
            this.pushState()
            break
          }
          const r = msg.type === 'toggleWrite' ? toggleWrite(sessionId, lang) : togglePriority(sessionId, lang)
          this.showNotice(r.message)
          this.updateStatusBar()
          this.pushState()
          break
        }
        case 'addCodexAccount': {
          if (this.authBusy !== 'idle') break
          const added = addCodexAccount()
          if (!added.ok || !added.account) {
            this.showNotice(lang === 'vi' ? 'Đã đạt số tài khoản tối đa.' : 'Maximum number of accounts reached.')
            this.pushState()
            break
          }
          // Set before any await, so a second click cannot add another account.
          this.authBusy = 'login'
          this.authAccountId = added.account.id
          this.loginUrl = ''
          this.showNotice(t.noticeOpeningLogin)
          this.pushState()
          const handle = startCodexLogin((url) => {
            this.loginUrl = url
            this.pushState()
          }, lang, added.account.codexHome)
          this.loginHandle = handle
          const res = await handle.done
          if (this.loginHandle === handle) {
            this.loginHandle = undefined
            this.authBusy = 'idle'
            this.authAccountId = ''
            this.loginUrl = ''
          }
          this.showNotice(res.message)
          await this.refreshAll()
          break
        }
        case 'removeCodexAccount': {
          const targetId = typeof msg.accountId === 'string' ? msg.accountId : ''
          if (!targetId) break
          const removed = removeCodexAccount(targetId)
          if (removed.ok) {
            clearAccountHealthEntry(`codex:${targetId}`)
            this.showNotice(lang === 'vi' ? 'Đã xoá hồ sơ tài khoản Codex.' : 'Removed Codex account profile.')
            await this.refreshAll()
          }
          break
        }
        case 'selectCodexAccount': {
          const targetId = typeof msg.accountId === 'string' ? msg.accountId : ''
          if (!targetId) break
          const res = setActiveCodexAccount(targetId)
          if (res.ok) {
            setActiveCliProvider('codex')
            if (readAccountStrategy() === 'smart' && this.selectedSessionId) {
              pinSessionAccount(this.selectedSessionId, targetId)
              pinSessionProvider(this.selectedSessionId, 'codex')
            }
            const picked = res.store.accounts.find((a) => a.id === targetId)
            this.activeAccountId = targetId
            this.showNotice(lang === 'vi' ? `Đang dùng ${picked?.label || targetId} cho request Codex tiếp theo.` : `Switched active Codex account to ${picked?.label || targetId}.`)
            await this.refreshFast()
          } else if (res.reason === 'locked') {
            this.showNotice(lang === 'vi' ? 'Tài khoản này đang bị khoá — hãy mở khoá trước khi dùng.' : 'This account is locked — unlock it first.')
            this.pushState()
          }
          break
        }
        case 'toggleCodexAccountLock': {
          const targetId = typeof msg.accountId === 'string' ? msg.accountId : ''
          if (!targetId) break
          const res = toggleCodexAccountLock(targetId)
          if (res.ok) {
            this.activeAccountId = res.store.activeId
            this.showNotice(res.locked
              ? (lang === 'vi' ? `Đã khoá ${res.label} — plugin sẽ không dùng tài khoản này.` : `Locked ${res.label} — plugin will skip this account.`)
              : (lang === 'vi' ? `Đã mở khoá ${res.label}.` : `Unlocked ${res.label}.`))
            await this.refreshFast()
          }
          break
        }
        case 'codexLogin': {
          if (this.authBusy !== 'idle') break
          const acc = this.findAccountHome(typeof msg.accountId === 'string' ? msg.accountId : undefined)
          if (!acc) break
          this.authBusy = 'login'
          this.authAccountId = acc.id
          this.loginUrl = ''
          this.showNotice(t.noticeOpeningLogin)
          this.pushState()
          const handle = startCodexLogin((url) => {
            this.loginUrl = url
            this.pushState()
          }, lang, acc.codexHome)
          this.loginHandle = handle
          const res = await handle.done
          if (this.loginHandle === handle) {
            this.loginHandle = undefined
            this.authBusy = 'idle'
            this.authAccountId = ''
            this.loginUrl = ''
          }
          this.showNotice(res.message)
          await this.refreshAll()
          break
        }
        case 'codexLogout': {
          if (this.authBusy !== 'idle') break
          const acc = this.findAccountHome(typeof msg.accountId === 'string' ? msg.accountId : undefined)
          if (!acc) break
          const pick = await vscode.window.showWarningMessage(
            `${t.confirmLogoutTitle} (${acc.label})`,
            t.confirmLogoutBtn,
          )
          if (pick !== t.confirmLogoutBtn) break
          this.authBusy = 'logout'
          this.authAccountId = acc.id
          this.showNotice(t.noticeLoggingOut)
          this.pushState()
          const res = await runCodexLogout(lang, acc.codexHome)
          this.authBusy = 'idle'
          this.authAccountId = ''
          this.showNotice(res.message)
          await this.refreshAll()
          break
        }
        case 'copyLoginUrl': {
          if (this.loginUrl) {
            await vscode.env.clipboard.writeText(this.loginUrl)
            this.showNotice(t.noticeCopiedLoginUrl)
            this.pushState()
          }
          break
        }
        case 'openLoginUrl': {
          if (this.loginUrl) {
            await vscode.env.openExternal(vscode.Uri.parse(this.loginUrl))
          }
          break
        }
        case 'cancelLogin': {
          this.loginHandle?.cancel()
          break
        }
        case 'codexResetQuota': {
          if (this.resetBusy) break
          const acc = this.findAccountHome(typeof msg.accountId === 'string' ? msg.accountId : undefined)
          if (!acc) break
          this.resetBusy = true
          this.resetAccountId = acc.id
          this.showNotice(t.resetRunning)
          this.pushState()
          const res = await runCodexResetQuota(this.pluginBinDir, lang, acc.codexHome)
          this.resetBusy = false
          this.resetAccountId = ''
          this.showNotice(res.message)
          await this.refreshFast()
          break
        }
        case 'testBeeApiSettings': {
          const { result, catalog } = await testBeeApiConnection({
            baseUrl: typeof msg.baseUrl === 'string' ? msg.baseUrl : undefined,
            apiKey: typeof msg.apiKey === 'string' ? msg.apiKey : undefined,
          })
          this.beeTestResult = result
          if (catalog.length > 0) this.beeCatalog = catalog
          this.pushState()
          break
        }
        case 'saveBeeApiSettings': {
          const res = updateBeeApiSettings({
            baseUrl: typeof msg.baseUrl === 'string' ? msg.baseUrl : undefined,
            apiKey: typeof msg.apiKey === 'string' ? msg.apiKey : undefined,
            mode: msg.mode === 'off' || msg.mode === 'fallback' || msg.mode === 'primary' ? msg.mode : undefined,
          })
          this.beeTestResult = undefined
          if (!res.ok) {
            this.showNotice(res.error || (lang === 'vi' ? 'Không lưu được cấu hình Bee Platform.' : 'Failed to save Bee Platform settings.'))
            this.pushState()
            break
          }
          if (res.config.apiKey) {
            const [acct, catalog] = await Promise.all([
              fetchBeeAccountInfo(res.config),
              fetchBeeCatalogModels(res.config),
            ])
            this.beeAccount = acct
            if (catalog.length > 0) this.beeCatalog = catalog
            if (acct?.error) {
              this.showNotice(lang === 'vi' ? `Đã lưu, nhưng kiểm tra key lỗi: ${acct.error}` : `Saved, but key verification failed: ${acct.error}`)
            } else if (typeof acct?.totalVND === 'number') {
              this.showNotice(lang === 'vi'
                ? `Đã kết nối Bee Platform · Số dư: ${Math.round(acct.totalVND).toLocaleString('vi-VN')}₫`
                : `Connected to Bee Platform · Balance: ${Math.round(acct.totalVND).toLocaleString('vi-VN')}₫`)
            } else {
              this.showNotice(lang === 'vi' ? 'Đã lưu cấu hình Bee Platform API.' : 'Saved Bee Platform API settings.')
            }
          } else {
            this.beeAccount = undefined
            this.showNotice(lang === 'vi' ? 'Đã lưu cấu hình Bee Platform.' : 'Saved Bee Platform settings.')
          }
          this.pushState()
          break
        }
        case 'clearBeeApiKey': {
          clearBeeApiKey()
          this.beeAccount = undefined
          this.beeCatalog = []
          this.beeTestResult = undefined
          this.showNotice(lang === 'vi' ? 'Đã xoá API Key Bee Platform.' : 'Cleared Bee Platform API key.')
          this.pushState()
          break
        }
        case 'setBeeApiMode': {
          if (msg.mode === 'off' || msg.mode === 'fallback' || msg.mode === 'primary') {
            const mode: 'off' | 'fallback' | 'primary' = msg.mode
            setBeeApiMode(mode)
            const labels = lang === 'vi'
              ? { off: 'Tắt', fallback: 'Dự phòng khi hết quota CLI', primary: 'Ưu tiên Bee Platform' }
              : { off: 'Off', fallback: 'Fallback when CLI quota is low', primary: 'Bee Platform Primary' }
            this.showNotice(`Bee Platform: ${labels[mode]}.`)
            this.pushState()
          }
          break
        }
        case 'reorderCodexAccounts':
        case 'reorderClaudeAccounts':
        case 'setCardOrder':
          if (!isStringArray(msg.order)) break
          if (msg.type === 'setCardOrder') {
            writeUiPrefs({ cardOrder: msg.order, orderUpdatedAt: Date.now() })
          } else {
            const reorder = msg.type === 'reorderCodexAccounts' ? reorderCodexAccounts : reorderClaudeAccounts
            if (!reorder(msg.order).ok) this.showNotice('Could not save account order.')
          }
          this.pushState()
          break
        case 'setMinimalMode':
          writeUiPrefs({ minimalMode: Boolean(msg.enabled) })
          this.pushState()
          break
        case 'setCompact':
          if (!['codex', 'agy', 'claude'].includes(msg.card) || typeof msg.compact !== 'boolean') break
          if (msg.card === 'codex' && typeof msg.accountId === 'string' && msg.accountId) {
            const map = readUiPrefs().codexCompactMap ?? this.context.globalState.get<Record<string, boolean>>('codexCompactMap')
            writeUiPrefs({ codexCompactMap: { ...map, [msg.accountId]: msg.compact } })
          } else {
            writeUiPrefs({ [msg.card + 'Compact']: msg.compact })
          }
          this.pushState()
          break
        case 'addClaudeAccount': {
          const hidden = !readClaudeCliConfig().showCard
          if (hidden) setClaudeShowCard(true)
          if (hidden && readClaudeAccountsStore().accounts.length > 0) {
            await this.refreshClaudeProbe()
            this.showNotice(lang === 'vi' ? 'Đã hiện lại thẻ Claude CLI.' : 'Shown Claude CLI cards.')
            this.pushState()
            break
          }
          const added = addClaudeAccount()
          if (added.ok && added.account) {
            const acc = added.account
            const loginRes = await startClaudeLogin(acc.configDir, () => {
              clearClaudeAccountCaches(acc.id, acc.configDir)
              void this.refreshClaudeProbe().then(() => this.pushState()).catch(() => {})
            })
            await this.refreshClaudeProbe()
            this.showNotice(loginRes.ok
              ? (lang === 'vi' ? `Đã thêm ${acc.label} — đang mở đăng nhập Claude...` : `Added ${acc.label} — opening Claude login...`)
              : loginRes.message)
          } else this.showNotice(lang === 'vi' ? 'Đã đạt giới hạn tối đa 10 tài khoản Claude.' : 'Maximum number of Claude accounts reached.')
          this.pushState()
          break
        }
        case 'removeClaudeAccount':
          removeClaudeAccount(msg.accountId)
          this.pushState()
          break
        case 'selectClaudeAccount': {
          const result = setActiveClaudeAccount(msg.accountId)
          if (result.ok) {
            setActiveCliProvider('claude')
            if (readAccountStrategy() === 'smart' && this.selectedSessionId) {
              pinClaudeSessionAccount(this.selectedSessionId, msg.accountId)
              pinSessionProvider(this.selectedSessionId, 'claude')
            }
          }
          this.pushState()
          break
        }
        case 'toggleClaudeAccountLock':
          toggleClaudeAccountLock(msg.accountId)
          this.pushState()
          break
        case 'claudeLogin':
        case 'claudeLogout': {
          const store = readClaudeAccountsStore()
          const id = msg.accountId ?? activeClaudeAccountId(store, readAccountStrategy(), this.selectedSessionId)
          const account = store.accounts.find(a => a.id === id)
          if (!account) {
            this.showNotice('Claude account not found.')
            this.pushState()
            break
          }
          const login = msg.type === 'claudeLogin'
          const onLoginExit = () => {
            clearClaudeAccountCaches(account.id, account.configDir)
            void this.refreshClaudeProbe().then(() => this.pushState()).catch(() => {})
          }
          const result = await (login
            ? startClaudeLogin(account.configDir, onLoginExit)
            : runClaudeLogout(account.configDir, account.id))
          if (!login && result.ok) await this.refreshClaudeProbe()
          this.showNotice(result.message)
          this.pushState()
          break
        }
        case 'setClaudeCliMode':
          if (msg.mode === 'off' || msg.mode === 'on' || msg.mode === 'fallback' || msg.mode === 'primary') {
            setClaudeCliMode(msg.mode)
            this.pushState()
          }
          break
        case 'setClaudeShowCard':
          if (typeof msg.show === 'boolean') {
            setClaudeShowCard(msg.show)
            this.pushState()
          }
          break
        case 'saveClaudeRouting':
          if (msg.routing && typeof msg.routing === 'object' && !Array.isArray(msg.routing)) {
            this.updateRouting(() => saveClaudeModelRouting(msg.routing), lang)
          }
          break
        case 'resetClaudeRouting':
          this.updateRouting(resetClaudeModelRouting, lang)
          break
        case 'saveCodexRouting':
          this.updateRouting(() => saveCodexModelRouting(msg.routing), lang)
          break
        case 'resetCodexRouting':
          this.updateRouting(resetCodexModelRouting, lang)
          break
        case 'saveBeeRouting':
          this.updateRouting(() => saveBeeModelRouting(msg.routing), lang)
          break
        case 'resetBeeRouting':
          this.updateRouting(resetBeeModelRouting, lang)
          break
        case 'addBeeModel': {
          const modelId = typeof msg.modelId === 'string' ? msg.modelId : ''
          const res = addBeeModel(modelId)
          if (!res.ok) {
            this.showNotice(res.error || (lang === 'vi' ? 'Model ID không hợp lệ.' : 'Invalid Model ID.'))
          } else {
            this.showNotice(lang === 'vi' ? `Đã lưu và chọn model ${res.config.activeModel}.` : `Saved and selected model ${res.config.activeModel}.`)
          }
          this.pushState()
          break
        }
        case 'removeBeeModel': {
          const modelId = typeof msg.modelId === 'string' ? msg.modelId : ''
          if (modelId) {
            removeBeeModel(modelId)
            this.showNotice(lang === 'vi' ? `Đã xoá model ${modelId}.` : `Removed model ${modelId}.`)
            this.pushState()
          }
          break
        }
        case 'selectBeeModel': {
          const modelId = typeof msg.modelId === 'string' ? msg.modelId : ''
          if (modelId) {
            const next = selectBeeModel(modelId)
            this.showNotice(lang === 'vi' ? `Đang chọn model Bee API: ${next.activeModel}.` : `Selected Bee API model: ${next.activeModel}.`)
            this.pushState()
          }
          break
        }
        case 'fetchBeeCatalog': {
          const cfg = readBeeApiConfig()
          const list = await fetchBeeCatalogModels(cfg)
          this.beeCatalog = list
          this.showNotice(list.length > 0
            ? (lang === 'vi' ? `Đã tải ${list.length} model gợi ý từ Bee Platform.` : `Loaded ${list.length} suggested models from Bee Platform.`)
            : (lang === 'vi' ? 'Không tải được danh sách model gợi ý.' : 'Could not load suggested models.'))
          this.pushState()
          break
        }
      }
    })
  }

  public dispose(): void {
    if (this.localTimer) clearInterval(this.localTimer)
    if (this.fastTimer) clearInterval(this.fastTimer)
    if (this.slowTimer) clearInterval(this.slowTimer)
    if (this.noticeTimer) clearTimeout(this.noticeTimer)
    if (this.watchDebounce) clearTimeout(this.watchDebounce)
    if (this.dataWatcher) this.dataWatcher.close()
    this.loginHandle?.cancel()
    this.statusBar.dispose()
  }
}

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0)
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

function syncGlobalPlugin(extensionPath: string): void {
  const srcDir = join(extensionPath, 'plugins', 'codex-router')
  const destDir = join(homedir(), '.gemini', 'config', 'plugins', 'codex-router')
  if (!existsSync(srcDir)) return

  const readVersion = (dir: string): string => {
    try {
      const parsed = JSON.parse(readFileSync(join(dir, 'plugin.json'), 'utf8'))
      return typeof parsed?.version === 'string' ? parsed.version : ''
    } catch {
      return ''
    }
  }

  const srcVer = readVersion(srcDir)
  const destVer = readVersion(destDir)
  // Never downgrade a newer global plugin (e.g. when Desktop uses a newer plugin than an older IDE VSIX).
  if (
    destVer &&
    srcVer &&
    compareSemver(destVer, srcVer) >= 0 &&
    existsSync(join(destDir, 'bin', 'mcp-server.mjs'))
  ) {
    return
  }

  try {
    mkdirSync(destDir, { recursive: true })
    cpSync(srcDir, destDir, { recursive: true, force: true })
  } catch {
    // non-fatal; user may not have write permission
  }
}

export function activate(context: vscode.ExtensionContext): void {
  syncGlobalPlugin(context.extensionPath)
  const controller = new CodexRouterController(context)

  context.subscriptions.push(
    controller,
    vscode.window.registerWebviewViewProvider(CodexRouterController.viewId, controller, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    vscode.commands.registerCommand('codex-router.openPanel', async () => {
      await vscode.commands.executeCommand('workbench.view.extension.codex-router-sidebar')
      await vscode.commands.executeCommand('codex-router.panel.focus')
    }),
    vscode.commands.registerCommand('codex-router.refresh', async () => {
      await controller.refreshAll(true)
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('codexRouter')) {
        controller.syncConfig(e)
        void controller.refreshFast()
      }
    }),
  )
}

export function deactivate(): void {
  // cleaned up via context.subscriptions
}
