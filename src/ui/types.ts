import type { Lang, WEBVIEW_STRINGS } from '../i18n'
import type { AddonId, AddonKind, AddonState } from '../addons'
import type { BeeAccountInfo, BeeApiMode, BeeApiPublicState as BackendBeeState, BeeTestResult } from '../bee-api'
import type { ClaudeCliPublicState } from '../claude-cli'
import type { DoctorReport } from '../doctor'
import type { Provider, ProviderApiMode, ProviderApiPublicState, TierModeModelMap } from '../provider-apis'
import type { UpdatesSnapshot } from '../updates'
import type { BeeModelRouting, CodexModelOption, CodexModelRouting } from '../routing'
import type {
  AccountHealthError,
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
  AccountHealthError,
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
  Provider,
  ProviderApiMode,
  ProviderApiPublicState,
  RecentSession,
  RunningTask,
  TierModeModelMap,
  TokenRow,
}

export type WebviewStrings = Record<keyof (typeof WEBVIEW_STRINGS)['en'], string>
export type I18nBundle = Record<Lang, WebviewStrings>
export type WebviewMessage = Record<string, unknown> & (
  | { type: 'runDoctor' }
  | { type: 'fixDoctor' }
  | ProviderApiMessage
  | { type: string }
)
export type PostMessageFn = (msg: WebviewMessage) => void

export type ProviderApiMessage = { provider: Provider } & (
  | { type: 'providerApiSetMode'; mode: ProviderApiMode }
  | { type: 'providerApiUpdateSettings'; apiKey?: string; showCard?: boolean }
  | { type: 'providerApiClearKey' }
  | { type: 'providerApiTest' | 'providerApiFetchCatalog'; apiKey?: string }
  | { type: 'providerApiAddModel' | 'providerApiRemoveModel' | 'providerApiSelectModel'; modelId: string }
  | { type: 'providerApiSaveRouting'; routing: { [M in keyof TierModeModelMap]?: Partial<TierModeModelMap[M]> } }
  | { type: 'providerApiResetRouting' }
  | { type: 'providerApiSetShowCard'; show: boolean }
)

export function toProviderTestResult(
  provider: Provider, result: Awaited<ReturnType<typeof import('../provider-apis').testProviderApiConnection>>,
): BeeTestResult {
  return {
    at: Date.now(),
    ok: result.ok,
    baseUrl: provider === 'openai' ? 'https://api.openai.com/v1' : 'https://api.anthropic.com/v1',
    catalogCount: result.models?.length,
    error: result.ok ? undefined : result.message,
  }
}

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
  openaiApi?: ProviderApiPublicState
  claudeApi?: ProviderApiPublicState
  openaiTestResult?: BeeTestResult
  claudeTestResult?: BeeTestResult
  addons?: AddonState[]
  tokenScope: 'session' | 'account' | 'all' | 'history'
  tokensByScope?: { session: LedgerSummary; account: LedgerSummary; all: LedgerSummary }
  tokens?: LedgerSummary
  updates?: UpdatesSnapshot
  doctorReport?: DoctorReport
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
