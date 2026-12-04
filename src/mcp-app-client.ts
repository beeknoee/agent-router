/// <reference lib="dom" />
import { App, applyDocumentTheme, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps'
import { HOST_STRINGS, WEBVIEW_STRINGS } from './i18n'
import type { PanelSnapshot } from './webview'

type Snapshot = PanelSnapshot & { codexCompact: boolean; agyCompact: boolean }
type Message = { type: string } & Record<string, unknown>

declare global {
  interface Window {
    __CODEX_LOGO__: string
    __AGY_LOGO__: string
    createPanel(post: (message: Message) => void, strings: typeof WEBVIEW_STRINGS,
      codexLogo: string, agyLogo: string): (state: Snapshot) => void
  }
}

const app = new App({ name: 'Codex Router', version: '0.1.6' }, {})
const render = window.createPanel(dispatchMessage, WEBVIEW_STRINGS, window.__CODEX_LOGO__, window.__AGY_LOGO__)
let state: Snapshot | undefined
let pending = 0
let queue = Promise.resolve()
let closed = false
let poll: number | undefined

function applyResult(result: { structuredContent?: unknown; isError?: boolean; content?: unknown }) {
  if (closed) return
  if (result.isError || !result.structuredContent) {
    const detail = Array.isArray(result.content) && result.content.find(item => item.type === 'text')
    throw new Error(detail?.text || 'Codex Router could not load the panel.')
  }
  const next = result.structuredContent as Snapshot
  if (state && next.updatedAt < state.updatedAt) return
  state = next
  render(next)
}

function showError(error: unknown) {
  if (closed) return
  const notice = error instanceof Error ? error.message : String(error)
  if (state) render({ ...state, refreshing: false, notice })
  else document.getElementById('root')!.textContent = notice
}

function callAction(action: string, args: Record<string, unknown> = {}) {
  pending++
  queue = queue.then(async () => {
    if (closed) return
    if (action === 'refresh' && state) {
      render({ ...state, refreshing: true, notice: HOST_STRINGS[state.lang].noticeRefreshing })
    }
    applyResult(await app.callServerTool({ name: 'codex_router_app_action', arguments: { action, ...args } }))
  }).catch(showError).finally(() => { pending-- })
  return queue
}

function confirmLogout(snapshot: Snapshot) {
  const dialog = document.createElement('dialog')
  const form = document.createElement('form')
  form.method = 'dialog'
  const question = document.createElement('p')
  question.textContent = HOST_STRINGS[snapshot.lang].confirmLogoutTitle
  form.append(question)
  for (const [value, label] of [['cancel', WEBVIEW_STRINGS[snapshot.lang].cancel], ['logout', HOST_STRINGS[snapshot.lang].confirmLogoutBtn]]) {
    const button = document.createElement('button')
    button.className = 'btn'
    button.value = value
    button.textContent = label
    form.append(button)
  }
  dialog.append(form)
  dialog.onclose = () => {
    if (dialog.returnValue === 'logout') void callAction('codexLogout')
    dialog.remove()
  }
  document.body.append(dialog)
  dialog.showModal()
}

async function loginLink(action: string, snapshot: Snapshot) {
  const url = new URL(snapshot.loginUrl)
  if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Invalid login URL')
  if (action === 'openLoginUrl') {
    const result = await app.openLink({ url: snapshot.loginUrl })
    if (result.isError) throw new Error(snapshot.lang === 'vi' ? 'Không mở được trình duyệt.' : 'Could not open the browser.')
    return
  }
  try {
    await navigator.clipboard.writeText(snapshot.loginUrl)
    if (state) render({ ...state, notice: HOST_STRINGS[snapshot.lang].noticeCopiedLoginUrl })
  } catch {
    // Allow manual copying in hosts that omit iframe clipboard permission.
    const input = document.createElement('input')
    input.className = 'session-select'
    input.readOnly = true
    input.value = snapshot.loginUrl
    document.querySelector('.auth-box')?.append(input)
    input.select()
  }
}

function dispatchMessage({ type, ...args }: Message) {
  if (type === 'codexLogout' && state) confirmLogout(state)
  else if ((type === 'copyLoginUrl' || type === 'openLoginUrl') && state?.loginUrl) {
    void loginLink(type, state).catch(showError)
  } else void callAction(type, args)
}

function applyContext(context: ReturnType<App['getHostContext']>) {
  if (context?.theme) applyDocumentTheme(context.theme)
  if (context?.styles?.variables) applyHostStyleVariables(context.styles.variables)
}

async function connect() {
  document.documentElement.classList.add('desktop')
  app.ontoolresult = result => {
    try { applyResult(result) } catch (error) { showError(error) }
  }
  app.onhostcontextchanged = applyContext
  app.onteardown = async () => {
    closed = true
    window.clearInterval(poll)
    return {}
  }
  await app.connect()
  applyContext(app.getHostContext())
  await callAction('getState')
  if (!closed) poll = window.setInterval(() => {
    if (!pending && !document.hidden) void callAction('getState')
  }, 5000)
}

void connect().catch(showError)
