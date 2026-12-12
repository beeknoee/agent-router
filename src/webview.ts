import { randomBytes } from 'node:crypto'
import { Lang, WEBVIEW_STRINGS } from './i18n'
import type { AddonState } from './addons'
import type { BeeApiPublicState, BeeTestResult } from './bee-api'
import type { ClaudeCliPublicState } from './claude-cli'
import type { CodexModelOption, CodexModelRouting } from './routing'
import type { AgyLimits, CodexAccountInfo, CodexAccountSlot, CodexCliStatus, RecentCall, TokenRow } from './metrics'
import type { UpdatesSnapshot } from './updates'
import type { CodexLimits, OffState, RecentSession, RunningTask } from './state'
import { PANEL_CSS, PANEL_JS } from './ui/generated-bundle'

export interface PanelSnapshot {
  lang: Lang
  cardOrder?: string[]
  minimalMode?: boolean
  codexStatus: CodexCliStatus
  claudeCli?: ClaudeCliPublicState
  claudeCompact?: boolean
  codexAccount?: CodexAccountInfo
  codexRouting?: CodexModelRouting
  codexModels?: CodexModelOption[]
  codexAccounts?: CodexAccountSlot[]
  activeAccountId?: string
  refreshing?: boolean
  offState: OffState
  accountStrategy?: 'smart' | 'sticky'
  guardOn: boolean
  reservePercent: number
  selectedSessionId: string
  sessions: RecentSession[]
  priorityOn: boolean
  priorityDefault?: boolean
  priorityInherited?: boolean
  writeOn: boolean
  writeDefault?: boolean
  writeInherited?: boolean
  codexLimits: CodexLimits
  agyLimits: AgyLimits
  beeApi?: BeeApiPublicState
  beeTestResult?: BeeTestResult
  addons?: AddonState[]
  tokenScope: 'session' | 'account' | 'all' | 'history'
  updates?: UpdatesSnapshot
  recentCalls?: RecentCall[]
  running: RunningTask[]
  authBusy: 'idle' | 'login' | 'logout'
  authAccountId?: string
  resetBusy?: boolean
  resetAccountId?: string
  loginUrl: string
  ledger: {
    rows: TokenRow[]
    totalInput?: number
    totalFresh: number
    totalCached: number
    totalOutput?: number
    totalReasoning?: number
    totalCalls: number
  }
  notice?: string
  updatedAt: number
}

export interface WebviewAssets {
  cspSource: string
  codexLogoUri: string
  agyLogoUri: string
}

export function renderWebviewHtml(assets: WebviewAssets): string {
  const nonce = randomBytes(16).toString('base64')
  const csp = `default-src 'none'; img-src ${assets.cspSource} data:; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';`
  return renderPanelHtml(`
    const vscode = acquireVsCodeApi();
    let state;
    const render = createPanel((message) => {
      if (message.type === 'setCompact' && message.card !== 'claude') {
        const cur = vscode.getState() || {};
        if (message.card === 'codex' && message.accountId) {
          const nextMap = { ...(cur.codexCompactMap || {}), [message.accountId]: message.compact };
          vscode.setState({ ...cur, codexCompactMap: nextMap });
        } else {
          vscode.setState({ ...cur, [message.card + 'Compact']: message.compact });
        }
        if (state) render({ ...state, ...vscode.getState() });
      } else vscode.postMessage(message);
    }, ${JSON.stringify(WEBVIEW_STRINGS)}, ${JSON.stringify(assets.codexLogoUri)}, ${JSON.stringify(assets.agyLogoUri)});
    window.addEventListener('message', ({ data }) => {
      if (data?.type === 'state') {
        state = data.payload;
        render({ ...state, ...vscode.getState() });
      }
    });
    vscode.postMessage({ type: 'ready' });
  `, { nonce, csp })
}

// Both hosts mount the same Preact UI bundle and supply their own action transport.
export function renderPanelHtml(script: string, security?: { nonce: string; csp: string }): string {
  const nonceAttr = security ? ` nonce="${security.nonce}"` : ''
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${security ? `<meta http-equiv="Content-Security-Policy" content="${security.csp}" />` : ''}
  <title>Agent Router</title>
  <style${nonceAttr}>${PANEL_CSS}</style>
</head>
<body>
  <div id="root"><div class="muted">Loading Agent Router...</div></div>
  <script${nonceAttr}>
${PANEL_JS}
${script}
  </script>
</body>
</html>`
}
