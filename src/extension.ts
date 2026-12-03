import * as vscode from 'vscode'
import { FSWatcher, cpSync, existsSync, mkdirSync, readFileSync, watch } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  AgyLimits,
  CodexCliStatus,
  LoginHandle,
  checkAntigravityLimits,
  checkCodexLimits,
  checkCodexStatus,
  readCodexLedger,
  runCodexLogout,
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
  readPriorityMode,
  readRecentSessions,
  readRunningTasks,
  readWriteMode,
  saveRouterConfig,
  toggleGuard,
  toggleOff,
  togglePriority,
  toggleWrite,
} from './state'
import { PanelSnapshot, renderWebviewHtml } from './webview'

class CodexRouterController implements vscode.WebviewViewProvider, vscode.Disposable {
  public static readonly viewId = 'codex-router.panel'

  private view?: vscode.WebviewView
  private statusBar: vscode.StatusBarItem
  private fastTimer?: NodeJS.Timeout
  private slowTimer?: NodeJS.Timeout
  private dataWatcher?: FSWatcher
  private watchDebounce?: NodeJS.Timeout

  private codexStatus: CodexCliStatus = 'unknown'
  private codexLimits: CodexLimits = { at: 0, plan: '' }
  private agyLimits: AgyLimits = { at: 0, buckets: [] }
  private sessions: RecentSession[] = []
  private running: RunningTask[] = []
  private selectedSessionId = ''
  private lastSeenActiveId = ''
  private tokenScope: 'session' | 'all' = 'session'
  private authBusy: 'idle' | 'login' | 'logout' = 'idle'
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
    this.statusBar.tooltip = 'Mở bảng điều khiển Codex Router'
    this.statusBar.show()

    this.syncConfig()
    this.startDataWatcher()
    void this.refreshAll()

    this.fastTimer = setInterval(() => {
      void this.refreshFast()
    }, 15000)

    this.slowTimer = setInterval(() => {
      void this.refreshSlow()
    }, 60000)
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

  private syncSelectedSession(): void {
    const newestId = this.sessions[0]?.conversationId ?? ''
    if (!this.selectedSessionId || !this.sessions.some((s) => s.conversationId === this.selectedSessionId)) {
      this.selectedSessionId = newestId
      this.lastSeenActiveId = newestId
      return
    }
    // If a new conversation became active (user sent a message in another chat), auto-follow it
    if (newestId && newestId !== this.lastSeenActiveId) {
      this.selectedSessionId = newestId
      this.lastSeenActiveId = newestId
    }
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
    const [status, agy] = await Promise.all([
      checkCodexStatus(this.pluginBinDir),
      checkAntigravityLimits(),
    ])
    this.codexStatus = status
    this.agyLimits = agy
    this.updateStatusBar()
    this.pushState()
  }

  public async refreshAll(): Promise<void> {
    await Promise.all([this.refreshFast(), this.refreshSlow()])
  }

  private updateStatusBar(): void {
    const off: OffState = readOffState()
    const now = Date.now()
    const pct5h = this.codexLimits.p ? leftPct(this.codexLimits.p, now) : null

    let text = pct5h !== null ? `Codex 5h ${pct5h}%` : 'Codex'
    if (this.running.length > 0) {
      text = `$(sync~spin) Codex đang chạy (${this.running.length})`
    } else if (off === 'disabled') {
      text = 'Codex: Đã tắt'
    } else if (off === 'auto') {
      text = pct5h !== null ? `Codex: Tạm dừng (${pct5h}%)` : 'Codex: Tạm dừng'
    }

    if (this.codexStatus === 'missing') {
      text += ' (chưa cài Codex)'
    } else if (this.codexStatus === 'login') {
      text += ' (chưa đăng nhập)'
    }

    this.statusBar.text = text

    const lines = ['Codex Router — Bấm để mở bảng điều khiển']
    if (off === 'disabled') lines.push('Trạng thái: Đang tắt (mọi hội thoại)')
    else if (off === 'auto') lines.push(`Trạng thái: Tự tạm dừng (hạn mức 5h ≤ ${this.getReservePercent()}%)`)
    else lines.push('Trạng thái: Đang bật')
    if (pct5h !== null) lines.push(`Hạn mức 5 giờ Codex: còn ${pct5h}%`)
    if (this.codexLimits.s) lines.push(`Hạn mức tuần Codex: còn ${leftPct(this.codexLimits.s, now)}%`)
    if (this.selectedSessionId) {
      lines.push(`Chế độ hội thoại hiện tại: ${readWriteMode(this.selectedSessionId) ? 'Sửa' : 'Chỉ đọc'}`)
      if (readPriorityMode(this.selectedSessionId)) lines.push('Ưu tiên Codex: Đang bật')
    }
    this.statusBar.tooltip = lines.join('\n')
  }

  private buildSnapshot(): PanelSnapshot {
    const offState = readOffState()
    const guardOn = readGuardOn()
    const sessionId = this.selectedSessionId
    const filter = this.tokenScope === 'session' && sessionId ? sessionId : undefined
    return {
      codexStatus: this.codexStatus,
      offState,
      guardOn,
      reservePercent: this.getReservePercent(),
      selectedSessionId: sessionId,
      sessions: this.sessions,
      priorityOn: readPriorityMode(sessionId),
      writeOn: readWriteMode(sessionId),
      codexLimits: this.codexLimits,
      agyLimits: this.agyLimits,
      tokenScope: this.tokenScope,
      running: this.running,
      authBusy: this.authBusy,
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

      switch (msg.type) {
        case 'ready':
          this.pushState()
          void this.refreshFast()
          break
        case 'refresh':
          this.showNotice('Đang làm mới hạn mức và thống kê...')
          this.pushState()
          await this.refreshAll()
          this.showNotice('Đã cập nhật số liệu mới nhất.')
          this.pushState()
          break
        case 'selectSession':
          if (typeof msg.sessionId === 'string') {
            this.selectedSessionId = msg.sessionId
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
          const r = toggleOff(this.codexLimits, reserve)
          this.showNotice(r.message)
          this.updateStatusBar()
          this.pushState()
          break
        }
        case 'toggleGuard': {
          const r = toggleGuard(this.codexLimits, reserve)
          this.showNotice(r.message)
          this.updateStatusBar()
          this.pushState()
          break
        }
        case 'toggleWrite':
        case 'togglePriority': {
          const sessionId = typeof msg.sessionId === 'string' && msg.sessionId ? msg.sessionId : this.selectedSessionId
          if (!this.sessions.some((s) => s.conversationId === sessionId)) {
            this.showNotice('Chưa xác định được mã hội thoại hợp lệ.')
            this.pushState()
            break
          }
          const r = msg.type === 'toggleWrite' ? toggleWrite(sessionId) : togglePriority(sessionId)
          this.showNotice(r.message)
          this.updateStatusBar()
          this.pushState()
          break
        }
        case 'codexLogin': {
          if (this.authBusy !== 'idle') break
          this.authBusy = 'login'
          this.loginUrl = ''
          this.showNotice('Đang mở trình duyệt để đăng nhập Codex...')
          this.pushState()
          const handle = startCodexLogin((url) => {
            this.loginUrl = url
            this.pushState()
          })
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
            'Đăng xuất tài khoản Codex CLI hiện tại?',
            'Đăng xuất',
          )
          if (pick !== 'Đăng xuất') break
          this.authBusy = 'logout'
          this.showNotice('Đang đăng xuất Codex CLI...')
          this.pushState()
          const res = await runCodexLogout()
          this.authBusy = 'idle'
          this.showNotice(res.message)
          await this.refreshAll()
          break
        }
        case 'copyLoginUrl': {
          if (this.loginUrl) {
            await vscode.env.clipboard.writeText(this.loginUrl)
            this.showNotice('Đã sao chép link đăng nhập Codex vào clipboard.')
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
      }
    })
  }

  public dispose(): void {
    if (this.fastTimer) clearInterval(this.fastTimer)
    if (this.slowTimer) clearInterval(this.slowTimer)
    if (this.noticeTimer) clearTimeout(this.noticeTimer)
    if (this.watchDebounce) clearTimeout(this.watchDebounce)
    if (this.dataWatcher) this.dataWatcher.close()
    this.loginHandle?.cancel()
    this.statusBar.dispose()
  }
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
  // Sync if missing, version changed, or mcp-server.mjs missing
  if (destVer === srcVer && existsSync(join(destDir, 'bin', 'mcp-server.mjs'))) {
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
