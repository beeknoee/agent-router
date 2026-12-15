import { App, applyDocumentTheme, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps'
import { WEBVIEW_STRINGS } from './i18n'
import { allowedExternalUrl } from './ui/types'

declare global {
  interface Window {
    __CODEX_LOGO__?: string
    __AGY_LOGO__?: string
    createPanel?: (
      post: (msg: Record<string, unknown>) => void,
      i18n: typeof WEBVIEW_STRINGS,
      codexLogo: string,
      agyLogo: string,
    ) => (data: Record<string, unknown>) => void
  }
}

const app = new App({ name: 'Agent Router', version: '0.3.0' }, {})

let lastState: Record<string, unknown> | null = null
let pinnedSessionId = ''
let latestSeq = 0
let inFlightAction = false

const render = window.createPanel
  ? window.createPanel(
      (msg: Record<string, unknown>) => {
        void dispatchMessage(msg)
      },
      WEBVIEW_STRINGS,
      window.__CODEX_LOGO__ || '',
      window.__AGY_LOGO__ || '',
    )
  : () => {}

function applyResult(res: unknown, seq: number): void {
  // Drop stale responses from older polls/requests that finished after a newer user action
  if (seq < latestSeq) return
  const obj = res as { structuredContent?: Record<string, unknown> } | undefined
  if (obj && obj.structuredContent && typeof obj.structuredContent === 'object') {
    const next = obj.structuredContent
    const sessions = Array.isArray(next.sessions) ? next.sessions : []
    if (pinnedSessionId && !sessions.some((s: unknown) => (s as { conversationId?: string })?.conversationId === pinnedSessionId)) {
      pinnedSessionId = ''
    }
    lastState = next
    render(lastState)
  }
}

async function callAction(args: Record<string, unknown>, isPoll = false): Promise<void> {
  if (isPoll && inFlightAction) return
  const seq = isPoll ? latestSeq : ++latestSeq
  if (!isPoll) inFlightAction = true
  try {
    const payload: Record<string, unknown> = { ...args }
    if (payload.sessionId === undefined && pinnedSessionId) {
      payload.sessionId = pinnedSessionId
    }
    if (payload.action === 'refresh' && lastState) {
      render({ ...lastState, refreshing: true })
    }
    const res = await app.callServerTool({
      name: 'codex_router_app_action',
      arguments: payload,
    }, payload.action === 'updateCliTool' ? { timeout: 150000 } : undefined)
    applyResult(res, seq)
  } catch (err) {
    if (!isPoll && seq >= latestSeq && lastState) {
      render({
        ...lastState,
        refreshing: false,
        notice: err instanceof Error ? err.message : String(err),
      })
    }
  } finally {
    if (!isPoll) inFlightAction = false
  }
}

async function dispatchMessage(msg: Record<string, unknown>): Promise<void> {
  const type = String(msg.type || '')
  if (type === 'copyLoginUrl') {
    const url = typeof lastState?.loginUrl === 'string' ? lastState.loginUrl : ''
    if (url && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(url)
        if (lastState) {
          const isVi = lastState.lang === 'vi'
          render({
            ...lastState,
            notice: isVi ? 'Đã sao chép link đăng nhập Codex vào clipboard.' : 'Copied Codex login link to clipboard.',
          })
        }
      } catch {
        // clipboard may be blocked in sandboxed iframe
      }
    }
    return
  }
  if (type === 'openLoginUrl') {
    const url = typeof lastState?.loginUrl === 'string' ? lastState.loginUrl : ''
    if (url) {
      try {
        await app.openLink({ url })
      } catch {
        // ignore if host does not support openLinks
      }
    }
    return
  }
  if (type === 'openExternalUrl') {
    const url = allowedExternalUrl(msg.url)
    if (url) {
      try {
        await app.openLink({ url })
      } catch {
        // ignore
      }
    }
    return
  }
  if (type === 'selectSession' && typeof msg.sessionId === 'string') {
    pinnedSessionId = msg.sessionId
  }
  const args: Record<string, unknown> = { action: type }
  if (msg.sessionId !== undefined) args.sessionId = msg.sessionId
  if (msg.scope !== undefined) args.scope = msg.scope
  if (msg.tool !== undefined) args.tool = msg.tool
  if (msg.lang !== undefined) args.lang = msg.lang
  if (msg.card !== undefined) args.card = msg.card
  if (Array.isArray(msg.order)) args.order = msg.order
  if (msg.compact !== undefined) args.compact = msg.compact
  if (msg.enabled !== undefined) args.enabled = msg.enabled
  if (msg.accountId !== undefined) args.accountId = msg.accountId
  if (msg.baseUrl !== undefined) args.baseUrl = msg.baseUrl
  if (msg.apiKey !== undefined) args.apiKey = msg.apiKey
  if (msg.mode !== undefined) args.mode = msg.mode
  if (msg.modelId !== undefined) args.modelId = msg.modelId
  if (msg.reservePercent !== undefined) args.reservePercent = msg.reservePercent
  if (msg.runId !== undefined) args.runId = msg.runId
  if (msg.show !== undefined) args.show = msg.show
  if (msg.showCard !== undefined) args.showCard = msg.showCard
  if (msg.provider !== undefined) args.provider = msg.provider
  if (msg.model !== undefined) args.model = msg.model
  if (msg.addonId !== undefined) args.addonId = msg.addonId
  if (msg.enable !== undefined) args.enable = msg.enable
  if (msg.routing !== undefined) args.routing = msg.routing
  await callAction(args, false)
}

// Register handlers BEFORE connecting so no notification is missed.
app.ontoolresult = (result) => {
  applyResult(result, latestSeq)
}

app.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme)
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables)
}

void (async () => {
  await app.connect()
  const ctx = app.getHostContext()
  if (ctx?.theme) applyDocumentTheme(ctx.theme)
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables)
  if (!lastState) {
    await callAction({ action: 'getState' }, true)
  }
  setInterval(() => {
    void callAction({ action: 'getState' }, true)
  }, 4000)
})()
