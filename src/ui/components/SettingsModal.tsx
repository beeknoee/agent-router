import { useEffect, useRef, useState } from 'preact/hooks'
import type { CLAUDE_EFFORT_OPTIONS, CLAUDE_MODEL_OPTIONS, ClaudeCliPublicState, ClaudeModelRouting } from '../../claude-cli'
import type { UpdatesSnapshot } from '../../updates'
import { CliInstallButton } from './InstallGuideModal'
import { BeeknoeeLogo, CheckIcon, ClaudeLogo, CodexLogoIcon, EyeIcon, EyeOffIcon, FlagIcon, RefreshIcon, SpinnerIcon, TagVersionIcon, TrashIcon, UpgradeArrowIcon } from '../icons'
import type {
  BeeApiMode, BeeApiPublicState, BeeModelRouting, BeeTestResult, CodexModelOption,
  CodexCliStatus, CodexModelRouting, Lang, PostMessageFn, WebviewStrings,
} from '../types'

const SETTINGS_TABS = ['general', 'codex', 'claude', 'bee'] as const
// Keep the webview fallbacks in sync without loading the Node-only CLI module.
const claudeModelOptions: typeof CLAUDE_MODEL_OPTIONS = [
  'claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2',
]
const claudeEfforts: typeof CLAUDE_EFFORT_OPTIONS = ['low', 'medium', 'high', 'xhigh', 'max']
export type SettingsTab = typeof SETTINGS_TABS[number]

interface SettingsModalProps {
  initialTab?: SettingsTab
  updates?: UpdatesSnapshot
  codexStatus: CodexCliStatus
  checkingUpdates?: boolean
  updatingCodexCli?: boolean
  updatingClaudeCli?: boolean
  codexRouting?: CodexModelRouting
  codexModels?: CodexModelOption[]
  codexRoutingPending?: boolean
  beeRoutingPending?: boolean
  bee: BeeApiPublicState
  claude: ClaudeCliPublicState
  showClaudeCardPending: boolean
  claudeRoutingPending: boolean
  lang: Lang
  t: WebviewStrings
  reservePercent: number
  testResult?: BeeTestResult
  isVi: boolean
  langPending: boolean
  reservePending: boolean
  showCardPending: boolean
  testing: boolean
  saving: boolean
  clearing: boolean
  onClose: () => void
  onPost: PostMessageFn
}

const LANG_ITEMS: Array<{ code: Lang; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'zh', label: '中文 (简体)' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
]

const TIER_HEADER: Record<Lang, string> = {
  en: 'Tier', vi: 'Độ khó', zh: '难度', es: 'Nivel', fr: 'Niveau',
}
const ACTIVE_BEE_ROUTING: BeeModelRouting = {
  read: { easy: '', medium: '', hard: '' },
  write: { easy: '', medium: '', hard: '' },
}

export function SettingsModal({
  initialTab = 'general',
  updates,
  codexStatus,
  checkingUpdates,
  updatingCodexCli,
  updatingClaudeCli,
  codexRouting,
  codexModels = [],
  codexRoutingPending = false,
  beeRoutingPending = false,
  bee,
  claude,
  showClaudeCardPending,
  claudeRoutingPending,
  lang,
  t,
  reservePercent,
  testResult,
  isVi,
  langPending,
  reservePending,
  showCardPending,
  testing,
  saving,
  clearing,
  onClose,
  onPost,
}: SettingsModalProps) {
  const [tab, setTab] = useState(initialTab)
  const [routeModes, setRouteModes] = useState<Record<Exclude<SettingsTab, 'general'>, 'read' | 'write'>>({
    codex: 'read', claude: 'read', bee: 'read',
  })
  const [codexEdit, setCodexEdit] = useState<CodexModelRouting>()
  const [beeEdit, setBeeEdit] = useState<BeeModelRouting>()
  const [claudeEdit, setClaudeEdit] = useState<ClaudeModelRouting>()
  const codexDraft = codexEdit ?? codexRouting
  const beeDraft = beeEdit ?? bee.routing ?? ACTIVE_BEE_ROUTING
  const claudeDraft = claudeEdit ?? claude.routing
  const tabLabels = { general: t.tabGeneral, codex: t.tabCodexModels, claude: t.tabClaudeModels, bee: t.tabBeeApi }
  const initialVerified = Boolean(bee.hasApiKey && bee.account && !bee.account.error)
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [mode, setMode] = useState<BeeApiMode>(!bee.hasApiKey && bee.mode === 'off' ? 'fallback' : bee.mode)
  const [reserveDraft, setReserveDraft] = useState(reservePercent)
  const [langMenuOpen, setLangMenuOpen] = useState(false)
  const [verified, setVerified] = useState(initialVerified)
  const [testError, setTestError] = useState(bee.hasApiKey && bee.account?.error ? bee.account.error : '')
  const awaitingTestAt = useRef<number | null>(null)
  const awaitingSaveRef = useRef(false)
  const langWrapRef = useRef<HTMLDivElement>(null)

  // Keep edits across panel refreshes until the host reflects the saved routing.
  useEffect(() => {
    if (codexEdit && JSON.stringify(codexEdit) === JSON.stringify(codexRouting)) setCodexEdit(undefined)
  }, [codexEdit, codexRouting])

  useEffect(() => {
    if (beeEdit && JSON.stringify(beeEdit) === JSON.stringify(bee.routing)) setBeeEdit(undefined)
  }, [beeEdit, bee.routing])

  useEffect(() => {
    if (claudeEdit && JSON.stringify(claudeEdit) === JSON.stringify(claude.routing)) setClaudeEdit(undefined)
  }, [claudeEdit, claude.routing])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (langMenuOpen) setLangMenuOpen(false)
        else onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, langMenuOpen])

  useEffect(() => {
    if (!langMenuOpen) return
    function onDocMouseDown(e: MouseEvent) {
      if (langWrapRef.current && e.target instanceof Node && !langWrapRef.current.contains(e.target)) {
        setLangMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocMouseDown)
    return () => document.removeEventListener('mousedown', onDocMouseDown)
  }, [langMenuOpen])

  useEffect(() => {
    setReserveDraft(reservePercent)
  }, [reservePercent])

  useEffect(() => {
    if (!bee.hasApiKey && !apiKey.trim()) {
      setVerified(false)
      setTestError('')
    }
  }, [bee.hasApiKey, apiKey])

  useEffect(() => {
    if (awaitingTestAt.current === null || !testResult) return
    if (testResult.at >= awaitingTestAt.current - 50) {
      awaitingTestAt.current = null
      if (testResult.ok) {
        setVerified(true)
        setTestError('')
      } else {
        setVerified(false)
        setTestError(testResult.error || (isVi ? 'Kiểm tra kết nối thất bại.' : 'Connection test failed.'))
      }
    }
  }, [testResult, isVi])

  useEffect(() => {
    if (awaitingSaveRef.current && !saving) {
      awaitingSaveRef.current = false
      onClose()
    }
  }, [saving, onClose])

  function invalidateTest() {
    setVerified(false)
    setTestError('')
  }

  function handleTest() {
    if (testing) return
    const trimmedKey = apiKey.trim()
    if (!trimmedKey && !bee.hasApiKey) {
      setVerified(false)
      setTestError(isVi ? 'Vui lòng nhập API Key trước khi kiểm tra.' : 'Please enter an API Key before testing.')
      return
    }
    setTestError('')
    awaitingTestAt.current = Date.now()
    onPost({
      type: 'testBeeApiSettings',
      baseUrl: bee.baseUrl,
      apiKey: trimmedKey || undefined,
    })
  }

  function handleSave(event: Event) {
    event.preventDefault()
    if (!verified || saving || testing) return
    awaitingSaveRef.current = true
    onPost({
      type: 'saveBeeApiSettings',
      baseUrl: bee.baseUrl,
      apiKey: apiKey.trim() || undefined,
      mode,
    })
    setApiKey('')
  }

  const modes: { value: BeeApiMode; label: string; tip?: string }[] = [
    { value: 'off', label: t.beeModeOff },
    {
      value: 'fallback',
      label: t.beeModeFallback,
      tip: isVi
        ? 'Tự động chuyển sang Beeknoee API khi toàn bộ tài khoản Codex còn ≤ 20% quota hoặc bị khoá.'
        : 'Automatically switch to Beeknoee API when every Codex account is at or below 20% quota or locked.',
    },
    {
      value: 'primary',
      label: t.beeModePrimary,
      tip: isVi
        ? 'Gọi thẳng model Beeknoee API đang chọn thay vì Codex.'
        : 'Use the selected Beeknoee API model directly instead of Codex.',
    },
  ]

  const currentLangItem = LANG_ITEMS.find((i) => i.code === lang) || LANG_ITEMS[0]
  const saveDisabled = !verified || saving || testing
  const saveTip = !verified
    ? isVi
      ? 'Hãy bấm "Kiểm tra" thành công trước khi lưu'
      : 'Click "Test" to verify before saving'
    : undefined

  const clearTip = isVi ? 'Xoá API Key' : 'Delete API Key'
  const isCodex = tab === 'codex'
  const isClaude = tab === 'claude'
  const isBee = tab === 'bee'
  const cliVersion = isCodex || isClaude ? updates?.[tab] : undefined
  const cliMissing = cliVersion?.missing || (!cliVersion?.installed && (isCodex ? codexStatus : claude.status) === 'missing')
  const cliUpdateTip = `${t.cliUpdateBtn}${cliVersion?.latest ? ' v' + cliVersion.latest : ''}`
  const updatingCli = isCodex ? updatingCodexCli : updatingClaudeCli
  const routeMode = tab === 'general' ? 'read' : routeModes[tab]
  const routingPending = isClaude ? claudeRoutingPending : isCodex ? codexRoutingPending : beeRoutingPending
  const routingTitle = isBee ? t.beeRoutingTitle : t.routingSectionTitle
  const routingHint = isClaude ? t.claudeRoutingHint : isCodex ? t.codexRoutingHint : t.beeRoutingHint
  const targetDraft = isClaude ? claudeDraft : codexDraft
  const setTargetEdit = isClaude ? setClaudeEdit : setCodexEdit
  const claudeModels = claude.catalogModels?.length ? claude.catalogModels : claudeModelOptions
  const models: readonly string[] = isClaude ? claudeModels : codexModels.map(option => option.slug)
  const tierLabels = { easy: t.tierEasyLabel, medium: t.tierMediumLabel, hard: t.tierHardLabel }

  function selectTab(next: SettingsTab) {
    setLangMenuOpen(false)
    setTab(next)
  }

  function resetRouting() {
    if (isCodex) {
      setCodexEdit(undefined)
      onPost({ type: 'resetCodexRouting' })
    } else if (isClaude) {
      setClaudeEdit(undefined)
      onPost({ type: 'resetClaudeRouting' })
    } else {
      setBeeEdit(undefined)
      onPost({ type: 'resetBeeRouting' })
    }
  }

  const routingActions = (
    <div class="routing-subactions">
      <button type="button" class="btn" disabled={routingPending} onClick={resetRouting}>
        {t.routingResetBtn}
      </button>
      <button
        type="button"
        class="btn primary btn-inline"
        aria-label={t.beeSave}
        disabled={routingPending || (isCodex && !codexDraft)}
        onClick={() => isCodex
          ? onPost({ type: 'saveCodexRouting', routing: codexDraft })
          : isClaude ? onPost({ type: 'saveClaudeRouting', routing: claudeDraft })
          : onPost({ type: 'saveBeeRouting', routing: beeDraft })}
      >
        {routingPending ? <SpinnerIcon /> : t.beeSave}
      </button>
    </div>
  )

  return (
    <div
      class="modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        class="modal-card modal-settings"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bee-settings-title"
      >
        <div class="modal-head">
          <div class="modal-title" id="bee-settings-title">
            {t.settingsTitle}
          </div>
          <button
            type="button"
            class="modal-close-x"
            aria-label={t.beeClose}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div class="settings-tabs" role="tablist" aria-label={t.settingsTitle}>
          {SETTINGS_TABS.map((item, index) => (
            <button
              key={item}
              id={`settings-tab-${item}`}
              type="button"
              role="tab"
              aria-selected={tab === item}
              aria-controls={tab === item ? 'settings-panel' : undefined}
              tabIndex={tab === item ? 0 : -1}
              class={`settings-tab${tab === item ? ' active' : ''}`}
              onClick={() => selectTab(item)}
              onKeyDown={(event) => {
                const last = SETTINGS_TABS.length - 1
                const positions: Record<string, number> = {
                  ArrowLeft: index === 0 ? last : index - 1,
                  ArrowRight: index === last ? 0 : index + 1,
                  Home: 0, End: last,
                }
                const next = SETTINGS_TABS[positions[event.key]]
                if (!next) return
                event.preventDefault()
                selectTab(next)
                document.getElementById(`settings-tab-${next}`)?.focus()
              }}
            >
              {item === 'codex' ? (
                <span class="settings-tab-inner"><CodexLogoIcon /><span>Codex</span></span>
              ) : item === 'claude' ? (
                <span class="settings-tab-inner"><ClaudeLogo /><span>Claude</span></span>
              ) : (
                tabLabels[item]
              )}
            </button>
          ))}
        </div>
        <div id="settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${tab}`}>
          {(isCodex || isClaude) && (
            <div class="cli-version-bar">
              <div class="cli-ver-left">
                <span class="cli-ver-icon" role="img" data-tip={t.cliVersionLabel} aria-label={t.cliVersionLabel}><TagVersionIcon /></span>
                {cliMissing ? <span class="cli-ver-missing">{t.cliNotInstalled}</span>
                  : <strong>{cliVersion?.installed ? `v${cliVersion.installed}` : '—'}</strong>}
                {(cliMissing || cliVersion?.hasUpdate) && cliVersion?.latest && <span class="cli-ver-new">→ v{cliVersion.latest}</span>}
              </div>
              <div class="cli-ver-right">
                {cliMissing ? (
                  <CliInstallButton tool={tab} t={t} onPost={onPost} npmAvailable={updates?.npmAvailable !== false}
                    installing={updatingCli} iconOnly latest={cliVersion?.latest} />
                ) : cliVersion?.hasUpdate || updatingCli ? (
                  <button type="button" class="btn icon-btn cli-update-icon-btn" disabled={updatingCli}
                    data-tip={cliUpdateTip} aria-label={updatingCli ? t.cliUpdatingBtn : cliUpdateTip}
                    onClick={() => onPost({ type: 'updateCliTool', tool: tab })}>
                    {updatingCli ? <SpinnerIcon /> : <UpgradeArrowIcon />}
                  </button>
                ) : cliVersion?.installed && cliVersion.installed === cliVersion.latest && (
                  <span class="cli-ver-ok">✓ {t.cliUpToDate}</span>
                )}
                <button type="button" class={`btn icon-btn${checkingUpdates ? ' spinning' : ''}`}
                  disabled={checkingUpdates || updatingCli} data-tip={t.cliCheckUpdateTip} aria-label={t.cliCheckUpdateTip}
                  onClick={() => onPost({ type: 'checkUpdates' })}>
                  <RefreshIcon />
                </button>
              </div>
            </div>
          )}
          {tab === 'general' && (
            <div class="modal-section">
              <div class="field-group">
                <div class="field-label field-label-row">
                  <span>{t.languageLabel}</span>
                  {langPending && <SpinnerIcon />}
                </div>
                <div class="lang-select-wrap" ref={langWrapRef}>
                  <button
                    type="button"
                    class="lang-select-btn"
                    disabled={langPending}
                    aria-haspopup="listbox"
                    aria-expanded={langMenuOpen}
                    onClick={() => setLangMenuOpen((open) => !open)}
                  >
                    <span class="lang-opt-left">
                      <FlagIcon code={currentLangItem.code} />
                      <span>{currentLangItem.label}</span>
                    </span>
                    <span class="lang-caret">▾</span>
                  </button>
                  {langMenuOpen && (
                    <div class="lang-select-menu" role="listbox">
                      {LANG_ITEMS.map((item) => (
                        <button
                          key={item.code}
                          type="button"
                          role="option"
                          class={`lang-select-opt${item.code === lang ? ' active' : ''}`}
                          onClick={() => {
                            setLangMenuOpen(false)
                            if (item.code !== lang) {
                              onPost({ type: 'setLanguage', lang: item.code })
                            }
                          }}
                        >
                          <span class="lang-opt-left">
                            <FlagIcon code={item.code} />
                            <span>{item.label}</span>
                          </span>
                          {item.code === lang && <span class="bee-suggest-tag">✓</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div class="field-group">
                <label class="field-label field-label-row" for="settings-reserve">
                  <span class="title-left">
                    <span>{t.reserveLabel}</span>
                    <span class="info-dot" data-tip={t.reserveTip} aria-label={t.reserveTip}>!</span>
                  </span>
                  <span class="reserve-val">
                    {reservePending ? <SpinnerIcon /> : `${reserveDraft}%`}
                  </span>
                </label>
                <input
                  id="settings-reserve"
                  type="range"
                  class="reserve-slider"
                  min={0}
                  max={100}
                  step={5}
                  disabled={reservePending}
                  value={reserveDraft}
                  onInput={(e) => setReserveDraft(Number((e.currentTarget as HTMLInputElement).value))}
                  onChange={(e) => {
                    const next = Number((e.currentTarget as HTMLInputElement).value)
                    setReserveDraft(next)
                    onPost({ type: 'setReservePercent', reservePercent: next })
                  }}
                />
              </div>

              <div class="switch-row switch-row-modal">
                <div class="switch-label">
                  <span class="switch-name">{t.showBeeCardLabel}</span>
                </div>
                <button
                  type="button"
                  class={`toggle${bee.showCard ? ' on' : ''}${showCardPending ? ' is-pending' : ''}`}
                  disabled={showCardPending}
                  aria-label={t.showBeeCardLabel}
                  aria-pressed={bee.showCard}
                  onClick={() => onPost({ type: 'setBeeShowCard', show: !bee.showCard })}
                />
              </div>
              <div class="switch-row switch-row-modal">
                <div class="switch-label">
                  <span class="switch-name">{t.showClaudeCardLabel}</span>
                </div>
                <button
                  type="button"
                  class={`toggle${claude.showCard ? ' on' : ''}${showClaudeCardPending ? ' is-pending' : ''}`}
                  disabled={showClaudeCardPending}
                  aria-label={t.showClaudeCardLabel}
                  aria-pressed={claude.showCard}
                  onClick={() => onPost({ type: 'setClaudeShowCard', show: !claude.showCard })}
                />
              </div>
            </div>
          )}
          {tab === 'bee' && (
            <form class="modal-section" onSubmit={handleSave}>
              <div class="section-title">
                <span class="title-left">
                  <BeeknoeeLogo />
                  <span>Beeknoee API</span>
                  <span class="info-dot" data-tip={t.beeSectionHint} aria-label={t.beeSectionHint}>!</span>
                </span>
              </div>

              <div class="field-group">
                <label class="field-label" for="bee-api-key">API Key</label>
                {bee.hasApiKey ? (
                  <div class="saved-key-box">
                    <span class="saved-key-left">
                      <span
                        class={`key-status-dot${verified ? ' ok' : ' err'}`}
                        data-tip={verified
                          ? (isVi ? 'API Key hợp lệ' : 'API Key verified')
                          : (isVi ? 'API Key chưa được kiểm tra hoặc lỗi' : 'API Key unverified or invalid')}
                      />
                      <span class="saved-key-text">{bee.maskedKey}</span>
                    </span>
                    <button
                      type="button"
                      class={`trash-btn${clearing ? ' is-pending' : ''}`}
                      disabled={clearing || testing || saving}
                      data-tip={clearTip}
                      aria-label={clearTip}
                      onClick={() => {
                        invalidateTest()
                        setApiKey('')
                        onPost({ type: 'clearBeeApiKey' })
                      }}
                    >
                      {clearing ? <SpinnerIcon /> : <TrashIcon />}
                    </button>
                  </div>
                ) : (
                  <div class="input-row">
                    <input
                      id="bee-api-key"
                      type={(showKey ? 'text' : 'password') as 'text'}
                      class="text-input"
                      value={apiKey}
                      onInput={(event) => {
                        setApiKey(event.currentTarget.value)
                        invalidateTest()
                      }}
                      placeholder="sk-bee-..."
                      autocomplete="off"
                      spellcheck={false}
                    />
                    <button
                      type="button"
                      class="btn icon-btn"
                      data-tip={showKey ? (isVi ? 'Ẩn API Key' : 'Hide API Key') : (isVi ? 'Hiện API Key' : 'Show API Key')}
                      aria-label={showKey ? (isVi ? 'Ẩn API Key' : 'Hide API Key') : (isVi ? 'Hiện API Key' : 'Show API Key')}
                      onClick={() => setShowKey((v) => !v)}
                    >
                      {showKey ? <EyeIcon /> : <EyeOffIcon />}
                    </button>
                  </div>
                )}
                {testError && <div class="modal-feedback err">{testError}</div>}
              </div>

              <div class="field-group field-group-last">
                <span id="bee-mode-label" class="field-label">
                  {t.beeModeLabel}
                </span>
                <div class="seg-group" role="group" aria-labelledby="bee-mode-label">
                  {modes.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      class={mode === option.value ? 'seg-btn active' : 'seg-btn'}
                      aria-pressed={mode === option.value}
                      data-tip={option.tip}
                      onClick={() => setMode(option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              <div class="routing-subactions">
                <button
                  type="button"
                  class={`btn btn-inline ${verified ? 'test-verified' : 'test-unverified'}${testing ? ' is-pending' : ''}`}
                  disabled={testing || saving || clearing}
                  data-tip={verified
                    ? (isVi ? 'API Key hợp lệ — bấm để kiểm tra lại' : 'API Key verified — click to re-test')
                    : (isVi ? 'Kiểm tra kết nối & API Key trước khi lưu' : 'Verify connection & API Key before saving')}
                  onClick={handleTest}
                >
                  {testing ? (
                    <SpinnerIcon />
                  ) : verified ? (
                    <>
                      <CheckIcon />
                      <span>{t.beeRetest}</span>
                    </>
                  ) : (
                    <span>{t.beeTest}</span>
                  )}
                </button>
                <button
                  type="submit"
                  class={`btn primary btn-inline${saving ? ' is-pending' : ''}`}
                  disabled={saveDisabled}
                  data-tip={saveTip}
                >
                  {saving ? <SpinnerIcon /> : t.beeSave}
                </button>
              </div>
            </form>
          )}
          {tab !== 'general' && (
            <section class={isBee ? 'bee-routing-section' : 'modal-section'}>
              <div class="section-title">{routingTitle}</div>
              <p class="modal-body">{routingHint}</p>
              {isBee && !bee.models.length ? (
                <p class="muted">{t.beeRoutingNoModelsHint}</p>
              ) : (
                <>
                  <div class="seg-group routing-modes" role="group" aria-label={routingTitle}>
                    {(['read', 'write'] as const).map((value) => (
                      <button
                        key={value}
                        type="button"
                        class={`seg-btn${routeMode === value ? ' active' : ''}`}
                        aria-pressed={routeMode === value}
                        onClick={() => setRouteModes(previous => ({ ...previous, [tab]: value }))}
                      >
                        {value === 'read' ? t.routingReadTab : t.routingWriteTab}
                      </button>
                    ))}
                  </div>
                  <div class={`routing-grid${isBee ? '' : ' with-effort'}`}>
                    <div class="routing-head">
                      <span>{TIER_HEADER[lang]}</span>
                      <span>{t.routingModelCol}</span>
                      {!isBee && <span>{t.routingEffortCol}</span>}
                    </div>
                    {(['easy', 'medium', 'hard'] as const).map((tier) => {
                      const target = targetDraft?.[routeMode][tier]
                      const model = target?.model ?? ''
                      const savedModel = isClaude ? claude.routing[routeMode][tier].model : model
                      const selected = codexModels.find((option) => option.slug === model)
                      const efforts = isClaude ? claudeEfforts : selected?.efforts.length ? selected.efforts : target ? [target.effort] : []
                      function updateTarget(model: string, effort: string) {
                        if (!targetDraft) return
                        setTargetEdit({
                          ...targetDraft,
                          [routeMode]: { ...targetDraft[routeMode], [tier]: { model, effort } },
                        })
                      }
                      return (
                        <div class="routing-row" key={tier}>
                          <span class="routing-tier">{tierLabels[tier]}</span>
                          {!isBee ? (
                            <>
                              <select class="routing-select" aria-label={`${tierLabels[tier]} · ${t.routingModelCol}`}
                                disabled={routingPending || !target} value={model}
                                onChange={(event) => {
                                  const next = event.currentTarget.value
                                  const levels = isClaude ? undefined : codexModels.find((option) => option.slug === next)?.efforts
                                  const effort = target?.effort ?? ''
                                  updateTarget(next, levels?.length && !levels.includes(effort) ? levels[0] : effort)
                                }}
                              >
                                {!models.includes(savedModel) && <option value={savedModel}>{savedModel}</option>}
                                {model !== savedModel && !models.includes(model) && <option value={model}>{model}</option>}
                                {models.map(id => <option key={id} value={id}>{id}</option>)}
                              </select>
                              <select class="routing-select routing-effort" aria-label={`${tierLabels[tier]} · ${t.routingEffortCol}`}
                                disabled={routingPending || !target} value={target?.effort ?? ''}
                                onChange={(event) => updateTarget(model, event.currentTarget.value)}
                              >
                                {efforts.map((effort) => <option key={effort} value={effort}>{effort}</option>)}
                              </select>
                            </>
                          ) : (
                            <select class="routing-select" aria-label={`${tierLabels[tier]} · ${t.routingModelCol}`}
                              disabled={routingPending} value={beeDraft[routeMode][tier]}
                              onChange={(event) => setBeeEdit({
                                ...beeDraft,
                                [routeMode]: { ...beeDraft[routeMode], [tier]: event.currentTarget.value },
                              })}
                            >
                              <option value="">{t.beeRoutingUseActive}</option>
                              {bee.models.map((id) => <option key={id} value={id}>{id}</option>)}
                            </select>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  {isBee && routingActions}
                </>
              )}
            </section>
          )}
          <div class="modal-actions">
            {(isCodex || isClaude) && routingActions}
            <button type="button" class="btn" onClick={onClose}>{t.beeClose}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
