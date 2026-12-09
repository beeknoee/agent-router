import type { Lang, WEBVIEW_STRINGS } from '../i18n'
import type { AddonId, AddonKind, AddonState } from '../addons'
import type { BeeAccountInfo, BeeApiMode, BeeApiPublicState, BeeTestResult } from '../bee-api'
import type {
  AgyBucket,
  AgyLimits,
  CodexAccountInfo,
  CodexAccountSlot,
  CodexCliStatus,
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
  BeeApiPublicState,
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

export interface PanelData {
  lang: Lang
  codexStatus: CodexCliStatus
  codexAccount?: CodexAccountInfo
  codexAccounts?: CodexAccountSlot[]
  activeAccountId?: string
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
  beeApi?: BeeApiPublicState
  beeTestResult?: BeeTestResult
  addons?: AddonState[]
  tokenScope: 'session' | 'account' | 'all'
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
  codexCompact?: boolean
  agyCompact?: boolean
  codexCompactMap?: Record<string, boolean>
}
