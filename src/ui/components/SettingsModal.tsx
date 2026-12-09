import { useEffect, useRef, useState } from 'preact/hooks'
import { BeeknoeeLogo, CheckIcon, EyeIcon, EyeOffIcon, FlagIcon, SpinnerIcon, TrashIcon } from '../icons'
import type { BeeApiMode, BeeApiPublicState, BeeTestResult, Lang, PostMessageFn, WebviewStrings } from '../types'

interface SettingsModalProps {
  bee: BeeApiPublicState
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

const GENERAL_TITLES: Record<Lang, string> = {
  en: 'General',
  vi: 'Chung',
  zh: '常规',
  es: 'General',
  fr: 'Général',
}

export function SettingsModal({
  bee,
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
        <form onSubmit={handleSave}>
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

          <div class="modal-section">
            <div class="section-title">
              <span class="title-left"><span>{GENERAL_TITLES[lang]}</span></span>
            </div>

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
                max={90}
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
                onClick={() => onPost({ type: 'setBeeShowCard', show: !bee.showCard })}
              />
            </div>
          </div>

          <div class="modal-section">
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
          </div>

          <div class="modal-actions">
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
            <button type="button" class="btn" onClick={onClose}>
              {t.beeClose}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
