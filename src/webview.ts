import { randomBytes } from 'node:crypto'
import { Lang, WEBVIEW_STRINGS } from './i18n'
import type { AgyLimits, CodexAccountInfo, CodexCliStatus, TokenRow } from './metrics'
import type { CodexLimits, OffState, RecentSession, RunningTask } from './state'

export interface PanelSnapshot {
  lang: Lang
  codexStatus: CodexCliStatus
  codexAccount?: CodexAccountInfo
  refreshing?: boolean
  offState: OffState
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
  tokenScope: 'session' | 'all'
  running: RunningTask[]
  authBusy: 'idle' | 'login' | 'logout'
  resetBusy?: boolean
  loginUrl: string
  ledger: {
    rows: TokenRow[]
    totalFresh: number
    totalCached: number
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
      if (message.type === 'setCompact') {
        vscode.setState({ ...vscode.getState(), [message.card + 'Compact']: message.compact });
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

// Both hosts mount the same renderer and supply their own action transport.
export function renderPanelHtml(script: string, security?: { nonce: string; csp: string }): string {
  const nonceAttr = security ? ` nonce="${security.nonce}"` : ''
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${security ? `<meta http-equiv="Content-Security-Policy" content="${security.csp}" />` : ''}
  <title>Codex Router</title>
  <style${nonceAttr}>
    :root.desktop {
      color-scheme: dark;
      --panel-bg: #181a1f;
      --panel-card: #22252b;
      --panel-text: #e6e9ed;
      --panel-muted: #adb3bd;
      --vscode-foreground: var(--color-text-primary, var(--panel-text));
      --vscode-descriptionForeground: var(--color-text-secondary, var(--panel-muted));
      --vscode-sideBarSectionHeader-background: var(--color-background-secondary, var(--panel-card));
      --vscode-dropdown-background: var(--color-background-primary, var(--panel-bg));
      --vscode-panel-border: var(--color-border-primary, rgba(128,128,128,0.28));
      --vscode-font-family: var(--font-sans, system-ui, sans-serif);
      background: var(--color-background-primary, var(--panel-bg));
    }
    :root.desktop[data-theme="light"] {
      color-scheme: light;
      --panel-bg: #fff;
      --panel-card: #f4f5f7;
      --panel-text: #202328;
      --panel-muted: #555d68;
    }
    .desktop:not([data-theme="light"]) .logo-mono { filter: invert(1); }
    .desktop dialog {
      color: var(--vscode-foreground);
      background: var(--vscode-dropdown-background);
      border: 1px solid var(--cr-border);
      border-radius: 6px;
      max-width: 90%;
    }
    .desktop dialog .btn + .btn { margin-left: 6px; }
    :root {
      color-scheme: dark light;
      --cr-bg: var(--vscode-sideBar-background, var(--color-background-primary, #181818));
      --cr-fg: var(--vscode-foreground, var(--color-text-primary, #e6e6e6));
      --cr-border: var(--vscode-panel-border, var(--color-border-primary, rgba(128,128,128,0.25)));
      --cr-card: var(--vscode-sideBarSectionHeader-background, var(--color-background-secondary, rgba(128,128,128,0.08)));
      --cr-muted: var(--vscode-descriptionForeground, var(--color-text-secondary, #888));
      --cr-btn-bg: var(--vscode-button-secondaryBackground, var(--color-background-tertiary, rgba(128,128,128,0.2)));
      --cr-btn-fg: var(--vscode-button-secondaryForeground, var(--color-text-primary, var(--cr-fg)));
      --cr-green: var(--vscode-charts-green, var(--color-text-success, #3fb950));
      --cr-yellow: var(--vscode-charts-yellow, var(--color-text-warning, #d29922));
      --cr-red: var(--vscode-charts-red, var(--color-text-danger, #f85149));
      --cr-blue: var(--vscode-charts-blue, var(--color-text-info, #388bfd));
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 10px;
      background: var(--cr-bg);
      color: var(--cr-fg);
      font-family: var(--vscode-font-family, var(--font-sans, system-ui, sans-serif));
      font-size: var(--vscode-font-size, 13px);
      line-height: 1.4;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-bottom: 10px;
    }
    .header-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
    .lang-btn {
      font-size: 10.5px;
      font-weight: 600;
      padding: 3px 6px;
      letter-spacing: 0.03em;
    }
    .title {
      font-weight: 600;
      font-size: 13px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .badge {
      font-size: 11px;
      padding: 1px 4px;
      font-weight: 600;
      border: none;
    }
    .badge.ok { color: var(--cr-green); }
    .badge.warn { color: var(--cr-yellow); }
    .badge.err { color: var(--cr-red); }
    .btn {
      background: var(--cr-btn-bg);
      color: var(--cr-btn-fg);
      border: 1px solid transparent;
      border-radius: 4px;
      padding: 3px 8px;
      font-size: 11px;
      cursor: pointer;
    }
    .btn:hover {
      background: var(--vscode-button-secondaryHoverBackground, rgba(128,128,128,0.35));
    }
    .icon-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 4px 6px;
      line-height: 1;
    }
    .icon-btn svg {
      width: 13px;
      height: 13px;
      display: block;
    }
    @keyframes cr-spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    .icon-btn.spinning svg {
      animation: cr-spin 0.9s linear infinite;
    }
    .meta-icon {
      width: 11px;
      height: 11px;
      display: inline-block;
      vertical-align: -1.5px;
      margin-right: 2px;
      opacity: 0.8;
    }
    .reset-count-btn {
      min-width: 22px;
      text-align: center;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      padding: 1px 6px;
    }
    .reset-count-btn.has-credit {
      color: var(--cr-green);
      border-color: rgba(63, 185, 80, 0.65);
      background: rgba(63, 185, 80, 0.14);
    }
    .reset-count-btn.has-credit:hover:not(:disabled) {
      background: rgba(63, 185, 80, 0.24);
      border-color: var(--cr-green);
    }
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.52);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 14px;
      z-index: 50;
    }
    .modal-card {
      width: 100%;
      max-width: 290px;
      background: var(--cr-bg);
      color: var(--cr-fg);
      border: 1px solid var(--cr-border);
      border-radius: 8px;
      padding: 12px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
    }
    .modal-title {
      font-weight: 600;
      font-size: 13px;
      margin-bottom: 6px;
    }
    .modal-body {
      font-size: 12px;
      color: var(--cr-muted);
      margin-bottom: 12px;
      line-height: 1.45;
    }
    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 6px;
    }
    .btn.primary {
      background: var(--cr-green);
      color: #0b160e;
      font-weight: 600;
    }
    .btn.primary:hover {
      filter: brightness(1.08);
    }
    .section {
      border: 1px solid var(--cr-border);
      border-radius: 6px;
      padding: 8px 10px;
      margin-bottom: 10px;
      background: var(--cr-card);
    }
    .section-title {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--cr-muted);
      margin: 0 0 8px 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
    }
    .title-left {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .info-dot {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      border: 1px solid var(--cr-muted);
      color: var(--cr-muted);
      font-size: 9.5px;
      font-weight: 700;
      line-height: 1;
      text-transform: none;
      letter-spacing: 0;
      cursor: help;
      opacity: 0.85;
    }
    .info-dot:hover {
      color: var(--cr-fg);
      border-color: var(--cr-fg);
      opacity: 1;
    }
    .title-right {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
    }
    .title-meta {
      font-size: 10.5px;
      text-transform: none;
      letter-spacing: 0;
      color: var(--cr-muted);
      font-weight: 400;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .collapse-btn {
      background: transparent;
      color: var(--cr-muted);
      border: 1px solid transparent;
      border-radius: 4px;
      width: 18px;
      height: 18px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
      font-size: 11px;
      line-height: 1;
    }
    .collapse-btn:hover {
      color: var(--vscode-foreground);
      background: rgba(128,128,128,0.18);
      border-color: var(--cr-border);
    }
    .short-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11.5px;
      padding: 2px 0;
    }
    .short-row + .short-row {
      margin-top: 4px;
      border-top: 1px solid rgba(128,128,128,0.1);
      padding-top: 4px;
    }
    .short-group {
      font-size: 11px;
      font-weight: 600;
      color: var(--vscode-foreground);
      min-width: 48px;
      flex-shrink: 0;
    }
    .short-items {
      display: flex;
      align-items: center;
      gap: 10px;
      flex: 1;
      justify-content: space-between;
    }
    .short-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      flex: 1;
      min-width: 0;
    }
    .short-label {
      color: var(--cr-muted);
      font-size: 11px;
      flex-shrink: 0;
    }
    .short-track {
      flex: 1;
      min-width: 24px;
      height: 5px;
      border-radius: 999px;
      background: rgba(128,128,128,0.22);
      overflow: hidden;
    }
    .short-pct {
      font-variant-numeric: tabular-nums;
      font-size: 11px;
      font-weight: 500;
      flex-shrink: 0;
    }
    .brand-logo {
      width: 15px;
      height: 15px;
      display: inline-block;
      vertical-align: middle;
      object-fit: contain;
    }
    .mini-btn {
      background: transparent;
      color: var(--vscode-textLink-foreground, var(--cr-blue));
      border: 1px solid var(--cr-border);
      border-radius: 4px;
      padding: 1px 6px;
      font-size: 10px;
      text-transform: none;
      letter-spacing: 0;
      cursor: pointer;
      line-height: 1.4;
    }
    .mini-btn:hover {
      background: rgba(128,128,128,0.18);
    }
    .mini-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .mini-btn.danger {
      color: var(--cr-muted);
    }
    .mini-btn.danger:hover {
      color: var(--cr-red);
      border-color: var(--cr-red);
    }
    .auth-box {
      margin-bottom: 8px;
      padding: 6px 8px;
      border-radius: 4px;
      font-size: 11px;
      background: rgba(56, 139, 253, 0.12);
      border-left: 3px solid var(--cr-blue);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .auth-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    html[data-theme="dark"] { color-scheme: dark; }
    html[data-theme="light"] { color-scheme: light; }
    body.vscode-dark .logo-mono,
    body.vscode-high-contrast .logo-mono,
    html[data-theme="dark"] .logo-mono {
      filter: invert(1);
    }
    .session-select {
      width: 100%;
      padding: 4px 6px;
      border-radius: 4px;
      border: 1px solid var(--vscode-dropdown-border, var(--cr-border));
      background: var(--vscode-dropdown-background, var(--vscode-input-background, var(--cr-bg)));
      color: var(--vscode-dropdown-foreground, var(--vscode-foreground, var(--cr-fg)));
      font-size: 12px;
      margin-bottom: 4px;
    }
    .session-select option {
      background: var(--vscode-dropdown-background, var(--cr-bg));
      color: var(--vscode-dropdown-foreground, var(--cr-fg));
    }
    .muted { color: var(--cr-muted); font-size: 11px; }
    .mt-4 { margin-top: 4px; }
    .switch-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 5px 0;
      border-bottom: 1px solid rgba(128,128,128,0.12);
    }
    .switch-row:last-child { border-bottom: none; padding-bottom: 0; }
    .switch-label { display: flex; flex-direction: column; }
    .switch-name { font-weight: 500; font-size: 12px; }
    .switch-sub { font-size: 11px; color: var(--cr-muted); }
    .switch-controls {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .default-btn {
      font-size: 10px;
      padding: 2px 6px;
      border-radius: 999px;
      border: 1px solid var(--cr-border);
      background: transparent;
      color: var(--cr-muted);
      cursor: pointer;
      white-space: nowrap;
      transition: border-color 0.15s, color 0.15s, background 0.15s;
    }
    .default-btn:hover {
      color: var(--cr-fg);
      border-color: var(--cr-muted);
    }
    .default-btn.on {
      color: var(--cr-green);
      border-color: rgba(63, 185, 80, 0.6);
      background: rgba(63, 185, 80, 0.14);
    }
    .default-btn.warn.on {
      color: var(--cr-yellow);
      border-color: rgba(210, 153, 34, 0.65);
      background: rgba(210, 153, 34, 0.14);
    }
    .toggle {
      position: relative;
      width: 36px;
      height: 20px;
      border-radius: 999px;
      border: 1px solid var(--cr-border);
      background: rgba(128,128,128,0.28);
      cursor: pointer;
      flex-shrink: 0;
      padding: 0;
      transition: background 0.15s ease;
    }
    .toggle::after {
      content: '';
      position: absolute;
      top: 2px;
      left: 2px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #fff;
      transition: transform 0.15s ease;
    }
    .toggle.on {
      background: var(--cr-green);
      border-color: var(--cr-green);
    }
    .toggle.on::after { transform: translateX(16px); }
    .toggle.warn.on {
      background: var(--cr-yellow);
      border-color: var(--cr-yellow);
    }
    .toggle:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .alert {
      margin-top: 6px;
      padding: 6px 8px;
      border-radius: 4px;
      font-size: 11px;
      border-left: 3px solid var(--cr-yellow);
      background: rgba(210, 153, 34, 0.12);
    }
    .alert.err {
      border-left-color: var(--cr-red);
      background: rgba(248, 81, 73, 0.12);
    }
    .bar-group { margin-bottom: 8px; }
    .bar-group:last-child { margin-bottom: 0; }
    .bar-head {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      margin-bottom: 3px;
    }
    .bar-track {
      width: 100%;
      height: 6px;
      border-radius: 999px;
      background: rgba(128,128,128,0.22);
      overflow: hidden;
    }
    .bar-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 0.2s ease;
    }
    .bar-fill.green { background: var(--cr-green); }
    .bar-fill.yellow { background: var(--cr-yellow); }
    .bar-fill.red { background: var(--cr-red); }
    .bar-meta {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: var(--cr-muted);
      margin-top: 2px;
    }
    .group-label {
      font-size: 11px;
      font-weight: 600;
      margin: 8px 0 4px 0;
      color: var(--vscode-foreground);
    }
    .group-label:first-of-type { margin-top: 2px; }
    .tabs {
      display: inline-flex;
      border: 1px solid var(--cr-border);
      border-radius: 4px;
      overflow: hidden;
    }
    .tab {
      background: transparent;
      color: var(--cr-muted);
      border: none;
      padding: 2px 7px;
      font-size: 11px;
      cursor: pointer;
    }
    .tab.active {
      background: var(--vscode-button-background, var(--cr-blue));
      color: var(--vscode-button-foreground, #fff);
    }
    .running-list {
      display: flex;
      flex-direction: column;
      gap: 5px;
      margin-bottom: 8px;
    }
    .running-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 5px 7px;
      border-radius: 4px;
      font-size: 11.5px;
      background: rgba(63, 185, 80, 0.12);
      border-left: 3px solid var(--cr-green);
    }
    .running-left {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .running-text {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .running-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--cr-green);
      flex-shrink: 0;
      animation: cr-pulse 1.1s ease-in-out infinite;
    }
    .running-elapsed {
      font-variant-numeric: tabular-nums;
      color: var(--cr-muted);
      font-size: 11px;
      flex-shrink: 0;
    }
    @keyframes cr-pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.35; transform: scale(0.8); }
    }
    .quota-label {
      font-weight: 600;
    }
    .quota-label.warn-blink {
      color: var(--cr-yellow);
      animation: cr-quota-blink 1.4s ease-in-out infinite;
    }
    .quota-label.crit-blink {
      color: var(--cr-red);
      animation: cr-quota-blink 0.95s ease-in-out infinite;
    }
    @keyframes cr-quota-blink {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.3; }
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
    }
    th, td {
      padding: 4px 2px;
      border-bottom: 1px solid rgba(128,128,128,0.12);
      text-align: right;
    }
    th:first-child, td:first-child { text-align: left; }
    th { color: var(--cr-muted); font-weight: 500; }
    tr.total td { font-weight: 600; border-bottom: none; }
    .notice {
      margin-bottom: 8px;
      padding: 6px 8px;
      border-radius: 4px;
      font-size: 11.5px;
      background: rgba(56, 139, 253, 0.14);
      border-left: 3px solid var(--cr-blue);
    }
  </style>
</head>
<body>
  <div id="root"><div class="muted">Loading Codex Router...</div></div>
  <script${nonceAttr}>
  function createPanel(post, I18N, CODEX_LOGO, AGY_LOGO) {
    const REFRESH_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.67"/><path d="M13.5 2.5v2.7h-2.7"/></svg>';
    const CLOCK_SVG = '<svg class="meta-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 4.8V8l2.2 1.4"/></svg>';
    let resetConfirmOpen = false;
    let lastRenderedData = null;

    function shortWinLabel(label, t) {
      if (label === t.win5h || label === '5 giờ' || label === '5 hours') return t.win5hShort;
      if (label === t.winWeek || label === 'Tuần' || label === 'Week') return t.winWeekShort;
      return label;
    }

    function shortGroupLabel(name) {
      if (name.includes('3P') || name.includes('bên thứ 3') || name.includes('3rd-party')) return '3P';
      return name;
    }

    function agyBucketGroup(b, t) {
      if (b.id && b.id.startsWith('gemini-')) return 'Gemini';
      if (b.id && b.id.startsWith('3p-')) return t.group3p;
      if (b.group === 'Khác' || b.group === 'Other') return t.groupOther;
      return b.group;
    }

    function agyBucketLabel(b, t) {
      if (b.id === 'gemini-5h' || b.id === '3p-5h') return t.win5h;
      if (b.id === 'gemini-weekly' || b.id === '3p-weekly') return t.winWeek;
      return b.label;
    }

    function chevronBtn(which, isCompact, t) {
      const title = isCompact ? t.expandTip : t.compactTip;
      const icon = isCompact ? '▾' : '▴';
      return '<button class="collapse-btn" data-compact="' + which + '" title="' + title + '">' + icon + '</button>';
    }

    function esc(s) {
      return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function fmtNum(n) {
      if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
      if (n >= 1e3) return (n / 1e3).toFixed(1) + 'k';
      return String(n || 0);
    }

    function two(n) { return String(n).padStart(2, '0'); }

    function hhmm(ms) {
      const d = new Date(ms);
      return two(d.getHours()) + ':' + two(d.getMinutes());
    }

    function cap(s) {
      if (!s) return '';
      return s.charAt(0).toUpperCase() + s.slice(1);
    }

    function inText(ms, now, t) {
      const m = Math.max(0, Math.round((ms - now) / 60000));
      if (m >= 1440) return Math.floor(m / 1440) + t.dayUnit + ' ' + Math.floor((m % 1440) / 60) + t.hourUnit;
      if (m >= 60) return Math.floor(m / 60) + t.hourUnit + ' ' + (m % 60) + t.minUnit;
      return m + t.minUnit;
    }

    function resetLabel(resetsAt, now, t) {
      if (!resetsAt) return t.notStarted;
      if (resetsAt <= now) return t.alreadyReset;
      return t.resetsIn + ' ' + inText(resetsAt, now, t) + ' (' + hhmm(resetsAt) + ')';
    }

    function barClass(pct) {
      if (pct <= 10) return 'red';
      if (pct <= 30) return 'yellow';
      return 'green';
    }

    function codexLeftPct(w, now) {
      if (w.resetsAt && w.resetsAt <= now) return 100;
      return Math.max(0, Math.min(100, Math.round(100 - w.used)));
    }

    function winName(m, t) {
      if (m === 300) return t.win5h;
      if (m === 10080) return t.winWeek;
      return m % 60 === 0 ? (m / 60) + t.winHoursSuffix : m + t.winMinsSuffix;
    }

    function leftText(pct, t) {
      return t.leftPrefix + pct + t.leftSuffix;
    }

    function shortSession(s) {
      const ws = (s.workspacePaths && s.workspacePaths[0]) ? s.workspacePaths[0].split(/[\\\\/]/).filter(Boolean).pop() : '';
      const label = s.title || ws || s.conversationId.slice(0, 8);
      const time = s.updatedAt ? hhmm(s.updatedAt) : '';
      return [label, time].filter(Boolean).join(' · ');
    }

    function updateElapsedTicks() {
      const now = Date.now();
      document.querySelectorAll('[data-started]').forEach((el) => {
        const started = Number(el.getAttribute('data-started') || 0);
        if (started > 0) {
          const sec = Math.max(0, Math.floor((now - started) / 1000));
          el.textContent = sec + 's';
        }
      });
    }

    setInterval(updateElapsedTicks, 1000);

    function render(data) {
      lastRenderedData = data;
      const { codexCompact, agyCompact } = data;
      const lang = data.lang === 'vi' ? 'vi' : 'en';
      const t = I18N[lang];
      const nextLang = lang === 'vi' ? 'en' : 'vi';
      document.documentElement.lang = lang;

      const now = Date.now();
      const isOff = data.offState !== 'enabled';
      const isAuto = data.offState === 'auto';
      const hasSession = Boolean(data.selectedSessionId);

      let badgeHtml = '';
      if (data.codexStatus === 'missing') {
        badgeHtml = '<span class="badge err">' + esc(t.badgeMissing) + '</span>';
      } else if (data.codexStatus === 'login') {
        badgeHtml = '<span class="badge warn">' + esc(t.badgeLogin) + '</span>';
      } else if (data.offState === 'disabled') {
        badgeHtml = '<span class="badge warn">' + esc(t.badgeOff) + '</span>';
      } else if (data.offState === 'auto') {
        badgeHtml = '<span class="badge warn">' + esc(t.badgeAuto) + '</span>';
      } else {
        badgeHtml = '<span class="badge ok">' + esc(t.badgeOn) + '</span>';
      }

      const noticeHtml = data.notice ? '<div class="notice">' + esc(data.notice) + '</div>' : '';

      // Session selector
      let sessionHtml = '';
      if (data.sessions && data.sessions.length > 0) {
        const opts = data.sessions.map(s =>
          '<option value="' + esc(s.conversationId) + '"' + (s.conversationId === data.selectedSessionId ? ' selected' : '') + '>' +
          esc(shortSession(s)) + '</option>'
        ).join('');
        sessionHtml =
          '<select id="sessionSelect" class="session-select">' + opts + '</select>' +
          '<div class="muted">' + esc(t.sessionAutoHint) + '</div>';
      } else {
        sessionHtml = '<div class="muted">' + esc(t.sessionEmpty) + '</div>';
      }

      // Alerts for switches
      let switchAlerts = '';
      if (data.codexStatus === 'missing') {
        switchAlerts += '<div class="alert err">' + t.alertMissingHtml + '</div>';
      } else if (data.codexStatus === 'login') {
        switchAlerts += '<div class="alert">' + t.alertLoginHtml + '</div>';
      }
      if (isOff && isAuto) {
        switchAlerts += '<div class="alert">' + esc(t.alertAutoPrefix + data.reservePercent + t.alertAutoMid + data.reservePercent + t.alertAutoSuffix) + '</div>';
      } else if (isOff && !isAuto) {
        switchAlerts += '<div class="alert">' + esc(t.alertOff) + '</div>';
      }
      if (!isOff && data.writeOn) {
        switchAlerts += '<div class="alert">' + t.alertWriteHtml + '</div>';
      }

      // Codex limits + right-aligned compact header meta (e.g. "Team · Update 13:49")
      const codexWins = [data.codexLimits.p, data.codexLimits.s].filter(Boolean);
      const codexWarnThreshold = Math.max(20, Number(data.reservePercent) || 20);
      const codexMinPct = codexWins.length > 0
        ? Math.min(...codexWins.map(w => codexLeftPct(w, now)))
        : null;
      const codexQuotaCls = codexMinPct === null
        ? ''
        : codexMinPct <= 10
          ? ' crit-blink'
          : codexMinPct <= codexWarnThreshold
            ? ' warn-blink'
            : '';
      const codexQuotaTip = codexMinPct !== null && codexMinPct <= codexWarnThreshold
        ? t.codexQuotaLowPrefix + codexMinPct + t.codexQuotaLowSuffix
        : t.codexQuotaTip;
      // Codex account tooltip on Codex logo hover
      const codexAcctLines = ['Codex'];
      const acct = data.codexAccount || {};
      const planText = cap(acct.plan || data.codexLimits.plan || '');
      if (data.codexStatus === 'missing') {
        codexAcctLines.push(t.accountMissing);
      } else if (data.codexStatus === 'login') {
        codexAcctLines.push(t.accountNotSignedIn);
      } else {
        if (acct.email) codexAcctLines.push(t.accountLabel + acct.email);
        else if (acct.name) codexAcctLines.push(t.accountLabel + acct.name);
        else if (acct.authMode === 'apikey') codexAcctLines.push(t.accountApiKey);
        else codexAcctLines.push(t.accountSignedIn);
        if (planText) codexAcctLines.push(t.planLabel + planText);
      }
      const codexLogoTip = codexAcctLines.join('\\n');

      const codexTimeStr = data.codexLimits.at ? hhmm(data.codexLimits.at) : '';
      const codexMetaParts = [];
      if (data.codexLimits.plan) codexMetaParts.push(esc(cap(data.codexLimits.plan)));
      if (codexTimeStr) codexMetaParts.push(CLOCK_SVG + esc(codexTimeStr));
      const codexMetaHtml = codexMetaParts.length > 0
        ? '<span class="title-meta"' + (codexTimeStr ? ' title="' + esc(t.updatedAtTip + codexTimeStr) + '"' : '') + '>' + codexMetaParts.join(' · ') + '</span>'
        : '';

      // Login / Logout button + banked quota reset count button right next to it
      let codexAuthBtnHtml = '';
      if (data.codexStatus !== 'missing') {
        if (data.authBusy === 'login') {
          codexAuthBtnHtml = '<button class="mini-btn" disabled>' + esc(t.authSigningIn) + '</button>';
        } else if (data.authBusy === 'logout') {
          codexAuthBtnHtml = '<button class="mini-btn" disabled>' + esc(t.authSigningOut) + '</button>';
        } else if (data.codexStatus === 'ok') {
          const resetInfo = data.codexLimits && data.codexLimits.resetCredits;
          const resetCount = resetInfo && typeof resetInfo.availableCount === 'number' ? resetInfo.availableCount : 0;
          const hasReset = resetCount > 0;
          const resetTip = hasReset
            ? t.resetCountAvailPrefix + resetCount + t.resetCountAvailSuffix
            : t.resetCountZeroTip;
          const resetBtnHtml = data.resetBusy
            ? '<button class="mini-btn reset-count-btn" disabled>' + esc(t.resetBusy) + '</button>'
            : '<button class="mini-btn reset-count-btn' + (hasReset ? ' has-credit' : '') + '" id="btnResetQuota"' + (!hasReset ? ' disabled' : '') + ' title="' + esc(resetTip) + '">' + resetCount + '</button>';
          codexAuthBtnHtml =
            '<button class="mini-btn danger" data-action="codexLogout" title="' + esc(t.logoutTip) + '">Logout</button>' +
            resetBtnHtml;
        } else {
          codexAuthBtnHtml = '<button class="mini-btn" data-action="codexLogin" title="' + esc(t.loginTip) + '">Login</button>';
        }
      }

      let codexAuthBoxHtml = '';
      if (data.authBusy === 'login') {
        codexAuthBoxHtml =
          '<div class="auth-box">' +
            '<div>' + esc(t.authWaiting) + '</div>' +
            '<div class="auth-actions">' +
              (data.loginUrl
                ? '<button class="btn" data-action="copyLoginUrl">' + esc(t.copyLink) + '</button>' +
                  '<button class="btn" data-action="openLoginUrl">' + esc(t.openBrowser) + '</button>'
                : '<span class="muted">' + esc(t.fetchingLink) + '</span>') +
              '<button class="btn" data-action="cancelLogin">' + esc(t.cancel) + '</button>' +
            '</div>' +
          '</div>';
      }

      let codexLimitsHtml = '';
      if (codexWins.length === 0) {
        codexLimitsHtml = '<div class="muted">' + esc(t.codexNoData) + '</div>';
      } else if (codexCompact) {
        codexLimitsHtml = '<div class="short-row"><div class="short-items">' + codexWins.map(w => {
          const pct = codexLeftPct(w, now);
          const wName = winName(w.minutes, t);
          const tip = wName + ': ' + leftText(pct, t) + ' · ' + resetLabel(w.resetsAt, now, t);
          return '<span class="short-chip" title="' + esc(tip) + '">' +
            '<span class="short-label">' + esc(shortWinLabel(wName, t)) + '</span>' +
            '<span class="short-track"><div class="bar-fill ' + barClass(pct) + '" data-pct="' + pct + '"></div></span>' +
            '<span class="short-pct">' + pct + '%</span>' +
          '</span>';
        }).join('') + '</div></div>';
      } else {
        codexLimitsHtml = codexWins.map(w => {
          const pct = codexLeftPct(w, now);
          return '<div class="bar-group">' +
            '<div class="bar-head"><span>' + esc(winName(w.minutes, t)) + '</span><span>' + esc(leftText(pct, t)) + '</span></div>' +
            '<div class="bar-track"><div class="bar-fill ' + barClass(pct) + '" data-pct="' + pct + '"></div></div>' +
            '<div class="bar-meta"><span>' + esc(resetLabel(w.resetsAt, now, t)) + '</span></div>' +
          '</div>';
        }).join('');
      }

      // Antigravity limits + right-aligned compact update time
      const agyBuckets = (data.agyLimits && Array.isArray(data.agyLimits.buckets)) ? data.agyLimits.buckets : [];
      const agyMinPct = agyBuckets.length > 0
        ? Math.min(...agyBuckets.map(b => b.remainingPct))
        : null;
      const agyQuotaCls = agyMinPct === null
        ? ''
        : agyMinPct <= 10
          ? ' crit-blink'
          : agyMinPct <= 20
            ? ' warn-blink'
            : '';
      const agyQuotaTip = agyMinPct !== null && agyMinPct <= 20
        ? t.agyQuotaLowPrefix + agyMinPct + t.agyQuotaLowSuffix
        : t.agyQuotaTip;
      const agyTimeStr = data.agyLimits && data.agyLimits.at ? hhmm(data.agyLimits.at) : '';
      const agyMetaHtml = agyTimeStr
        ? '<span class="title-meta" title="' + esc(t.updatedAtTip + agyTimeStr) + '">' + CLOCK_SVG + esc(agyTimeStr) + '</span>'
        : '';

      let agyLimitsHtml = '';
      if (!data.agyLimits || !data.agyLimits.buckets || data.agyLimits.buckets.length === 0) {
        agyLimitsHtml = '<div class="muted">' + esc(data.agyLimits?.error || t.agyNoData) + '</div>';
      } else {
        const grouped = Object.create(null);
        for (const b of data.agyLimits.buckets) {
          const gName = agyBucketGroup(b, t);
          if (!grouped[gName]) grouped[gName] = [];
          grouped[gName].push({ ...b, label: agyBucketLabel(b, t) });
        }
        if (agyCompact) {
          agyLimitsHtml = Object.entries(grouped).map(([groupName, list]) => {
            const items = list.map(b => {
              const tip = groupName + ' · ' + b.label + ': ' + leftText(b.remainingPct, t) + ' · ' + resetLabel(b.resetsAt, now, t);
              return '<span class="short-chip" title="' + esc(tip) + '">' +
                '<span class="short-label">' + esc(shortWinLabel(b.label, t)) + '</span>' +
                '<span class="short-track"><div class="bar-fill ' + barClass(b.remainingPct) + '" data-pct="' + b.remainingPct + '"></div></span>' +
                '<span class="short-pct">' + b.remainingPct + '%</span>' +
              '</span>';
            }).join('');
            return '<div class="short-row">' +
              '<span class="short-group" title="' + esc(groupName) + '">' + esc(shortGroupLabel(groupName)) + '</span>' +
              '<div class="short-items">' + items + '</div>' +
            '</div>';
          }).join('');
        } else {
          agyLimitsHtml = Object.entries(grouped).map(([groupName, list]) => {
            const bars = list.map(b =>
              '<div class="bar-group">' +
                '<div class="bar-head"><span>' + esc(b.label) + '</span><span>' + esc(leftText(b.remainingPct, t)) + '</span></div>' +
                '<div class="bar-track"><div class="bar-fill ' + barClass(b.remainingPct) + '" data-pct="' + b.remainingPct + '"></div></div>' +
                '<div class="bar-meta"><span>' + esc(resetLabel(b.resetsAt, now, t)) + '</span></div>' +
              '</div>'
            ).join('');
            return '<div class="group-label">' + esc(groupName) + '</div>' + bars;
          }).join('');
        }
      }

      // Realtime running commands in Token Codex section
      const runningList = (data.running || []).filter(r =>
        data.tokenScope === 'all' || !data.selectedSessionId || r.session === data.selectedSessionId
      );
      let runningHtml = '';
      if (runningList.length > 0) {
        runningHtml = '<div class="running-list">' + runningList.map(r => {
          const sec = Math.max(0, Math.floor((now - r.startedAt) / 1000));
          const label = (r.task || 'codex_delegate') + ' (' + r.tier + ' · ' + r.model + ')';
          return '<div class="running-item">' +
            '<div class="running-left">' +
              '<span class="running-dot"></span>' +
              '<span class="running-text" title="' + esc(label) + '">' + esc(t.runningPrefix + label) + '</span>' +
            '</div>' +
            '<span class="running-elapsed" data-started="' + r.startedAt + '">' + sec + 's</span>' +
          '</div>';
        }).join('') + '</div>';
      }

      // Token table
      let tokenHtml = '';
      if (!data.ledger || data.ledger.rows.length === 0) {
        tokenHtml = runningHtml
          ? ''
          : '<div class="muted">' + esc(t.noCallsPrefix + (data.tokenScope === 'session' ? t.noCallsSession : t.noCallsAll)) + '</div>';
      } else {
        const bodyRows = data.ledger.rows.map(r =>
          '<tr>' +
            '<td>' + esc(r.model) + '</td>' +
            '<td>' + fmtNum(r.fresh) + '</td>' +
            '<td>' + fmtNum(r.cached) + '</td>' +
            '<td>' + r.calls + '</td>' +
          '</tr>'
        ).join('');
        tokenHtml =
          '<table>' +
            '<thead><tr><th>' + esc(t.colModel) + '</th><th>' + esc(t.colFresh) + '</th><th>' + esc(t.colCache) + '</th><th>' + esc(t.colCalls) + '</th></tr></thead>' +
            '<tbody>' + bodyRows +
              '<tr class="total"><td>' + esc(t.rowTotal) + '</td><td>' + fmtNum(data.ledger.totalFresh) + '</td><td>' + fmtNum(data.ledger.totalCached) + '</td><td>' + data.ledger.totalCalls + '</td></tr>' +
            '</tbody>' +
          '</table>';
      }

      const resetAvailCount = (data.codexLimits && data.codexLimits.resetCredits && typeof data.codexLimits.resetCredits.availableCount === 'number')
        ? data.codexLimits.resetCredits.availableCount
        : 0;
      if (resetAvailCount <= 0) resetConfirmOpen = false;
      const resetModalHtml = resetConfirmOpen
        ? '<div class="modal-backdrop" id="resetModalBackdrop">' +
            '<div class="modal-card">' +
              '<div class="modal-title">' + esc(t.resetConfirmTitle) + '</div>' +
              '<div class="modal-body">' + esc(t.resetConfirmBodyPrefix + resetAvailCount + t.resetConfirmBodySuffix) + '</div>' +
              '<div class="modal-actions">' +
                '<button class="btn" id="btnCancelReset">' + esc(t.cancel) + '</button>' +
                '<button class="btn primary" id="btnConfirmReset">' + esc(t.resetConfirmBtn) + '</button>' +
              '</div>' +
            '</div>' +
          '</div>'
        : '';

      document.getElementById('root').innerHTML =
        '<div class="header">' +
          '<div class="title">Codex Router ' + badgeHtml + '</div>' +
          '<div class="header-actions">' +
            '<button class="btn lang-btn" id="btnLang" title="' + esc(t.langSwitchTip) + '">' + lang.toUpperCase() + '</button>' +
            '<button class="btn icon-btn' + (data.refreshing ? ' spinning' : '') + '" id="btnRefresh" title="' + esc(t.refresh) + '" aria-label="' + esc(t.refresh) + '">' + REFRESH_SVG + '</button>' +
          '</div>' +
        '</div>' +
        noticeHtml +
        '<div class="section">' +
          '<div class="section-title"><span>' + esc(t.sectionSession) + '</span></div>' +
          sessionHtml +
        '</div>' +
        '<div class="section">' +
          '<div class="section-title"><span>' + esc(t.sectionSwitches) + '</span></div>' +
          '<div class="switch-row">' +
            '<div class="switch-label"><span class="switch-name">' + esc(t.swOffName) + '</span><span class="switch-sub">' + esc(t.swOffSub) + '</span></div>' +
            '<button class="toggle ' + (!isOff ? 'on' : '') + '" data-action="toggleOff" title="' + esc(t.swOffTip) + '"></button>' +
          '</div>' +
          '<div class="switch-row">' +
            '<div class="switch-label"><span class="switch-name">' + esc(t.swPriorityName) + '</span><span class="switch-sub">' + esc(t.swPrioritySub + (hasSession ? ' · ' + (data.priorityInherited ? t.swScopeDefault : t.swScopeCustom) : '')) + '</span></div>' +
            '<div class="switch-controls">' +
              '<button class="default-btn' + (data.priorityDefault ? ' on' : '') + '" data-action="togglePriorityDefault" title="' + esc(t.swPriorityDefaultTip) + '">' + esc(t.swPriorityDefaultLabel) + '</button>' +
              '<button class="toggle ' + (data.priorityOn ? 'on' : '') + '" data-action="togglePriority"' + (isOff || !hasSession ? ' disabled' : '') + ' title="' + esc(t.swPriorityTip) + '"></button>' +
            '</div>' +
          '</div>' +
          '<div class="switch-row">' +
            '<div class="switch-label"><span class="switch-name">' + esc(t.swGuardPrefix + data.reservePercent + '%') + '</span><span class="switch-sub">' + esc(t.swGuardSub) + '</span></div>' +
            '<button class="toggle ' + (data.guardOn ? 'on' : '') + '" data-action="toggleGuard" title="' + esc(t.swGuardTip) + '"></button>' +
          '</div>' +
          '<div class="switch-row">' +
            '<div class="switch-label"><span class="switch-name">' + esc(data.writeOn ? t.swModeWrite : t.swModeRead) + '</span><span class="switch-sub">' + esc(t.swModeSub + (hasSession ? ' · ' + (data.writeInherited ? t.swScopeDefault : t.swScopeCustom) : '')) + '</span></div>' +
            '<div class="switch-controls">' +
              '<button class="default-btn warn' + (data.writeDefault ? ' on' : '') + '" data-action="toggleWriteDefault" title="' + esc(t.swWriteDefaultTip) + '">' + esc(t.swWriteDefaultLabel) + '</button>' +
              '<button class="toggle warn ' + (data.writeOn ? 'on' : '') + '" data-action="toggleWrite"' + (isOff || !hasSession ? ' disabled' : '') + ' title="' + esc(t.swModeTip) + '"></button>' +
            '</div>' +
          '</div>' +
          switchAlerts +
        '</div>' +
        '<div class="section">' +
          '<div class="section-title">' +
            '<span class="title-left"><span class="quota-label' + codexQuotaCls + '" title="' + esc(codexQuotaTip) + '">Quota</span> <img class="brand-logo logo-mono" src="' + CODEX_LOGO + '" alt="Codex" title="' + esc(codexLogoTip) + '" /> ' + codexAuthBtnHtml + '</span>' +
            '<span class="title-right">' + codexMetaHtml + chevronBtn('codex', codexCompact, t) + '</span>' +
          '</div>' +
          codexAuthBoxHtml +
          codexLimitsHtml +
        '</div>' +
        '<div class="section">' +
          '<div class="section-title">' +
            '<span class="title-left"><span class="quota-label' + agyQuotaCls + '" title="' + esc(agyQuotaTip) + '">Quota</span> <img class="brand-logo" src="' + AGY_LOGO + '" alt="Antigravity" title="Antigravity" /></span>' +
            '<span class="title-right">' + agyMetaHtml + chevronBtn('agy', agyCompact, t) + '</span>' +
          '</div>' +
          agyLimitsHtml +
        '</div>' +
        '<div class="section">' +
          '<div class="section-title">' +
            '<span class="title-left"><span>' + esc(t.sectionTokens) + '</span><span class="info-dot" title="' + esc(t.freshFormula) + '" aria-label="' + esc(t.freshFormula) + '">!</span></span>' +
            '<div class="tabs">' +
              '<button class="tab ' + (data.tokenScope === 'session' ? 'active' : '') + '" data-scope="session">' + esc(t.tabSession) + '</button>' +
              '<button class="tab ' + (data.tokenScope === 'all' ? 'active' : '') + '" data-scope="all">' + esc(t.tabAll) + '</button>' +
            '</div>' +
          '</div>' +
          runningHtml +
          tokenHtml +
        '</div>' +
        resetModalHtml;

      document.querySelectorAll('.bar-fill[data-pct]').forEach((el) => {
        const pct = Number(el.dataset.pct);
        el.style.width = pct + '%';
      });

      document.getElementById('btnResetQuota')?.addEventListener('click', () => {
        if (resetAvailCount > 0 && !data.resetBusy) {
          resetConfirmOpen = true;
          if (lastRenderedData) render(lastRenderedData);
        }
      });

      document.getElementById('btnCancelReset')?.addEventListener('click', () => {
        resetConfirmOpen = false;
        if (lastRenderedData) render(lastRenderedData);
      });

      document.getElementById('resetModalBackdrop')?.addEventListener('click', (e) => {
        if (e.target && e.target.id === 'resetModalBackdrop') {
          resetConfirmOpen = false;
          if (lastRenderedData) render(lastRenderedData);
        }
      });

      document.getElementById('btnConfirmReset')?.addEventListener('click', () => {
        resetConfirmOpen = false;
        if (lastRenderedData) render({ ...lastRenderedData, resetBusy: true });
        post({ type: 'codexResetQuota' });
      });

      document.getElementById('btnLang')?.addEventListener('click', () => {
        post({ type: 'setLanguage', lang: nextLang });
      });

      document.getElementById('btnRefresh')?.addEventListener('click', () => {
        post({ type: 'refresh' });
      });

      document.getElementById('sessionSelect')?.addEventListener('change', (e) => {
        post({ type: 'selectSession', sessionId: e.target.value });
      });

      document.querySelectorAll('[data-action]').forEach((el) => {
        el.addEventListener('click', () => {
          const type = el.getAttribute('data-action');
          const selectEl = document.getElementById('sessionSelect');
          const currentSessionId = (selectEl && selectEl.value) ? selectEl.value : data.selectedSessionId;
          if (type === 'toggleWrite' || type === 'togglePriority') {
            post({ type, sessionId: currentSessionId });
          } else {
            post({ type });
          }
        });
      });

      document.querySelectorAll('[data-scope]').forEach((el) => {
        el.addEventListener('click', () => {
          post({ type: 'setScope', scope: el.getAttribute('data-scope') });
        });
      });

      document.querySelectorAll('[data-compact]').forEach((el) => {
        el.addEventListener('click', () => {
          const which = el.getAttribute('data-compact');
          post({ type: 'setCompact', card: which, compact: !(which === 'codex' ? codexCompact : agyCompact) });
        });
      });
    }

    return render;
  }
  ${script}
  </script>
</body>
</html>`
}
