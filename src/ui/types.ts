import type { Lang, WEBVIEW_STRINGS } from '../i18n'
import type { AddonId, AddonKind, AddonState } from '../addons'
import type { BeeAccountInfo, BeeApiMode, BeeApiPublicState as BackendBeeState, BeeTestResult } from '../bee-api'
import type { BeeModelRouting, CodexModelOption, CodexModelRouting } from '../routing'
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
export type BeeApiPublicState = Omit<BackendBeeState, 'routing'> & { routing?: BeeModelRouting }

export interface PanelData {
  lang: Lang
  codexStatus: CodexCliStatus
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
