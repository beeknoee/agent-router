import type { Lang, WEBVIEW_STRINGS } from '../i18n'
import type { AddonId, AddonKind, AddonState } from '../addons'
import type { BeeAccountInfo, BeeApiMode, BeeApiPublicState as BackendBeeState, BeeTestResult } from '../bee-api'
import type { ClaudeCliPublicState } from '../claude-cli'
import type { UpdatesSnapshot } from '../updates'
import type { BeeModelRouting, CodexModelOption, CodexModelRouting } from '../routing'
import type {
  AgyBucket,
  AgyLimits,
  CodexAccountInfo,
  CodexAccountSlot,
  CodexCliStatus,
  LedgerSummary,
  RecentCall,
  TokenRow,
} from '../metrics'
import type {
  CodexLimits,
  CodexWin,
  OffState,
  RecentSession,
  RunningTask,
} from '../state'

export type {
  AddonId,
  AddonKind,
  AddonState,
  AgyBucket,
  AgyLimits,
  BeeAccountInfo,
  BeeApiMode,
  BeeModelRouting,
  CodexModelOption,
  CodexModelRouting,
  BeeTestResult,
  CodexAccountInfo,
  CodexAccountSlot,
  CodexCliStatus,
  CodexLimits,
  CodexWin,
  Lang,
  OffState,
  RecentSession,
  RunningTask,
  TokenRow,
}

export type WebviewStrings = Record<keyof (typeof WEBVIEW_STRINGS)['en'], string>
export type I18nBundle = Record<Lang, WebviewStrings>
export type PostMessageFn = (msg: Record<string, unknown>) => void

export function allowedExternalUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return
  try {
    const url = new URL(value)
    if (url.username || url.password || url.protocol !== 'https:') return
    if (['https://platform.beeknoee.com', 'https://nodejs.org', 'https://docs.anthropic.com'].includes(url.origin)) {
      return url.href
    }
    const repos = ['/beeknoee/agent-router', '/upstash/context7', '/colbymchenry/codegraph', '/obra/superpowers', '/anthropics/skills', '/openai/codex']
    if (url.origin === 'https://github.com' && repos.some(repo => url.pathname === repo || url.pathname.startsWith(repo + '/'))) {
      return url.href
    }
  } catch {
    return
  }
}

export type BeeApiPublicState = Omit<BackendBeeState, 'routing'> & { routing?: BeeModelRouting }

export interface PanelData {
  lang: Lang
  cardOrder?: string[]
  codexStatus: CodexCliStatus
  claudeCli?: ClaudeCliPublicState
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
  tokensByScope?: { session: LedgerSummary; account: LedgerSummary; all: LedgerSummary }
  tokens?: LedgerSummary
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
  minimalMode?: boolean
  codexCompact?: boolean
  claudeCompact?: boolean
  agyCompact?: boolean
  codexCompactMap?: Record<string, boolean>
}
