import * as vscode from 'vscode'
import { FSWatcher, cpSync, existsSync, mkdirSync, readFileSync, watch } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { HOST_STRINGS, Lang, resolveLang } from './i18n'
import { logActivity, shortId } from './logger'
import {
  AgyLimits,
  CodexAccountInfo,
  CodexCliStatus,
  LoginHandle,
  checkAntigravityLimits,
  checkCodexLimits,
  checkCodexStatus,
  readCodexAccount,
  readCodexLedger,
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
  applyGuard,
  leftPct,
  readGuardOn,
  readOffState,
  readPriorityDefault,
  readPriorityMode,
  readPriorityOverride,
  readRecentSessions,
  readRunningTasks,
  readWriteDefault,
  readWriteMode,
  readWriteOverride,
  saveRouterConfig,
  toggleGuard,
  toggleOff,
  togglePriority,
  togglePriorityDefault,
  toggleWrite,
  toggleWriteDefault,
} from './state'
import { PanelSnapshot, renderWebviewHtml } from './webview'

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
  private codexAccount: CodexAccountInfo = {}
  private codexLimits: CodexLimits = { at: 0, plan: '' }
  private agyLimits: AgyLimits = { at: 0, buckets: [] }
  private sessions: RecentSession[] = []
  private running: RunningTask[] = []
  private selectedSessionId = ''
  private lastSeenActiveId = ''
  private lastSeenActiveAt = 0
  private tokenScope: 'session' | 'all' = 'session'
  private authBusy: 'idle' | 'login' | 'logout' = 'idle'
  private resetBusy = false
  private refreshing = false
  private loginUrl = ''
  private loginHandle?: LoginHandle
  private lastNotice = ''
  private noticeTimer?: NodeJS.Timeout

  private readonly pluginBinDir: string

  constructor(private readonly context: vscode.ExtensionContext) {
    this.pluginBinDir = join(context.extensionPath, 'plugins', 'codex-router', 'bin')
    this.statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 95)
    this.statusBar.command = 'codex-router.openPanel'
    this.statusBar.text = 'Codex'
    this.statusBar.tooltip = HOST_STRINGS[this.getLang()].statusTooltipInit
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

  private getLang(): Lang {
    const cfg = vscode.workspace.getConfiguration('codexRouter')
    return resolveLang(cfg.get<string>('language', 'auto'), vscode.env.language)
  }

  private getReservePercent(): number {
    const cfg = vscode.workspace.getConfiguration('codexRouter')
    const raw = cfg.get<number>('reservePercent', 20)
    return Number.isFinite(raw) && raw >= 0 ? Math.min(100, Math.round(raw)) : 20
  }

  public syncConfig(): void {
    const cfg = vscode.workspace.getConfiguration('codexRouter')
    saveRouterConfig({
      easy_model: (cfg.get<string>('easyModel', '') || '').trim() || undefined,
      easy_effort: (cfg.get<string>('easyEffort', '') || '').trim() || undefined,
      medium_model: (cfg.get<string>('mediumModel', '') || '').trim() || undefined,
      medium_effort: (cfg.get<string>('mediumEffort', '') || '').trim() || undefined,
      hard_model: (cfg.get<string>('hardModel', '') || '').trim() || undefined,
      hard_effort: (cfg.get<string>('hardEffort', '') || '').trim() || undefined,
      reserve_percent: this.getReservePercent(),
    })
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

  public async refreshFast(): Promise<void> {
    this.sessions = readRecentSessions()
    this.running = readRunningTasks()
    this.syncSelectedSession()
    this.codexLimits = await checkCodexLimits(this.pluginBinDir)
    applyGuard(this.codexLimits, this.getReservePercent())
    this.updateStatusBar()
    this.pushState()
  }

  public async refreshSlow(): Promise<void> {
    const lang = this.getLang()
    const [status, agy] = await Promise.all([
      checkCodexStatus(this.pluginBinDir),
      checkAntigravityLimits(lang),
    ])
    this.codexStatus = status
    this.codexAccount = status === 'ok' ? readCodexAccount() : {}
    this.agyLimits = agy
    this.updateStatusBar()
    this.pushState()
  }

  public async refreshAll(): Promise<void> {
    await Promise.all([this.refreshFast(), this.refreshSlow()])
  }

  private updateStatusBar(): void {
    const t = HOST_STRINGS[this.getLang()]
    const off: OffState = readOffState()
    const now = Date.now()
    const pct5h = this.codexLimits.p ? leftPct(this.codexLimits.p, now) : null

    let text = pct5h !== null ? `Codex 5h ${pct5h}%` : 'Codex'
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

  private buildSnapshot(): PanelSnapshot {
    const offState = readOffState()
    const guardOn = readGuardOn()
    const sessionId = this.selectedSessionId
    const filter = this.tokenScope === 'session' && sessionId ? sessionId : undefined
    return {
      lang: this.getLang(),
      codexStatus: this.codexStatus,
      codexAccount: this.codexAccount,
      refreshing: this.refreshing,
      offState,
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
      agyLimits: this.agyLimits,
      tokenScope: this.tokenScope,
      running: this.running,
      authBusy: this.authBusy,
      resetBusy: this.resetBusy,
      loginUrl: this.loginUrl,
      ledger: readCodexLedger(filter),
      notice: this.lastNotice || undefined,
      updatedAt: Date.now(),
    }
  }

  private pushState(): void {
    if (!this.view) return
    void this.view.webview.postMessage({ type: 'state', payload: this.buildSnapshot() })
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

      switch (msg.type) {
        case 'ready':
          this.pushState()
          void this.refreshFast()
          break
        case 'setLanguage':
          if (msg.lang === 'en' || msg.lang === 'vi') {
            await vscode.workspace.getConfiguration('codexRouter').update('language', msg.lang, vscode.ConfigurationTarget.Global)
            this.updateStatusBar()
            this.pushState()
          }
          break
        case 'refresh':
          this.refreshing = true
          this.showNotice(t.noticeRefreshing)
          this.pushState()
          try {
            await this.refreshAll()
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
        case 'setScope':
          if (msg.scope === 'session' || msg.scope === 'all') {
            this.tokenScope = msg.scope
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
        case 'codexLogin': {
          if (this.authBusy !== 'idle') break
          this.authBusy = 'login'
          this.loginUrl = ''
          this.showNotice(t.noticeOpeningLogin)
          this.pushState()
          const handle = startCodexLogin((url) => {
            this.loginUrl = url
            this.pushState()
          }, lang)
          this.loginHandle = handle
          const res = await handle.done
          if (this.loginHandle === handle) {
            this.loginHandle = undefined
            this.authBusy = 'idle'
            this.loginUrl = ''
          }
          this.showNotice(res.message)
          await this.refreshAll()
          break
        }
        case 'codexLogout': {
          if (this.authBusy !== 'idle') break
          const pick = await vscode.window.showWarningMessage(
            t.confirmLogoutTitle,
            t.confirmLogoutBtn,
          )
          if (pick !== t.confirmLogoutBtn) break
          this.authBusy = 'logout'
          this.showNotice(t.noticeLoggingOut)
          this.pushState()
          const res = await runCodexLogout(lang)
          this.authBusy = 'idle'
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
          this.resetBusy = true
          this.showNotice(t.resetRunning)
          this.pushState()
          const res = await runCodexResetQuota(this.pluginBinDir, lang)
          this.resetBusy = false
          this.showNotice(res.message)
          await this.refreshFast()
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
      await controller.refreshAll()
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('codexRouter')) {
        controller.syncConfig()
        void controller.refreshFast()
      }
    }),
  )
}

export function deactivate(): void {
  // cleaned up via context.subscriptions
}
