import { useEffect, useRef, useState } from 'preact/hooks'
import { BeeknoeeLogo, PlusIcon, RefreshIcon, SettingsIcon, SpinnerIcon } from '../icons'
import type { BeeApiMode, BeeApiPublicState, PostMessageFn, WebviewStrings } from '../types'

interface BeePlatformCardProps {
  bee: BeeApiPublicState
  t: WebviewStrings
  isVi: boolean
  isPending: (key: string) => boolean
  onOpenSettings: () => void
  onPost: PostMessageFn
}

function fmtVnd(n?: number): string {
  return typeof n === 'number' && Number.isFinite(n)
    ? `${Math.round(n).toLocaleString('vi-VN')}₫`
    : ''
}

function getBalanceTip(account: NonNullable<BeeApiPublicState['account']>, t: WebviewStrings, isLow: boolean): string {
  const spentTotalStr =
    typeof account.totalCostVND === 'number'
      ? `${fmtVnd(account.totalCostVND)}${typeof account.totalRequests === 'number' ? ` (${account.totalRequests.toLocaleString('vi-VN')} ${t.beeCallsUnit})` : ''}`
      : ''
  const rows: Array<[string, string]> = [
    [t.beeBalTotal, fmtVnd(account.totalVND)],
    [t.beeBalMain, fmtVnd(account.realVND)],
    [t.beeBalBonus, fmtVnd(account.bonusVND)],
    [t.beeSpent7d, fmtVnd(account.last7DaysCostVND)],
    [t.beeSpentTotal, spentTotalStr],
    [t.planLabel.replace(/[:：\s]+$/, ''), account.plan || ''],
    [t.accountLabel.replace(/[:：\s]+$/, ''), account.email || account.name || ''],
  ]
  const lines = rows.filter(([, value]) => Boolean(value)).map(([label, value]) => `${label}: ${value}`)
  lines.push(isLow ? t.beeLowBalTip : t.beeOpenDashTip)
  return lines.join('\n')
}

export function BeePlatformCard({
  bee,
  t,
  isVi,
  isPending,
  onOpenSettings,
  onPost,
}: BeePlatformCardProps) {
  const [draftModel, setDraftModel] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [addModalOpen, setAddModalOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const modalInputRef = useRef<HTMLInputElement>(null)

  const modelId = draftModel.trim()
  const addPending = isPending('addBeeModel') || isPending(`addBeeModel:${modelId}`)
  const modePending = isPending('setBeeApiMode')
  const catalogPending = isPending('fetchBeeCatalog')
  const hidePending = isPending('setBeeShowCard')
  const hasModels = bee.models.length > 0

  useEffect(() => {
    if (!menuOpen) return
    function onDocMouseDown(e: MouseEvent) {
      if (wrapRef.current && e.target instanceof Node && !wrapRef.current.contains(e.target)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocMouseDown)
    return () => document.removeEventListener('mousedown', onDocMouseDown)
  }, [menuOpen])

  useEffect(() => {
    if (!addModalOpen) return
    modalInputRef.current?.focus()
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setAddModalOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [addModalOpen])

  const catalog = Array.isArray(bee.catalogModels) ? bee.catalogModels : []
  const query = modelId.toLowerCase()
  const filteredModels = query
    ? catalog.filter((id) => id.toLowerCase().includes(query))
    : catalog

  const modes: Record<BeeApiMode, { next: BeeApiMode; label: string; cls: string }> = {
    off: { next: 'fallback', label: t.beeModeOff, cls: ' is-off' },
    fallback: { next: 'primary', label: t.beeModeFallback, cls: ' is-fallback' },
    primary: { next: 'off', label: t.beeModePrimary, cls: ' is-primary' },
  }

  const mode = modes[bee.mode]
  const headerTip = bee.hasApiKey
    ? `Beeknoee API · ${mode.label}`
    : isVi
      ? 'Beeknoee API · Chưa có API Key'
      : 'Beeknoee API · No API key'
  const modeTip = isVi
    ? `Đang ở chế độ: ${mode.label} (bấm để chuyển sang ${modes[mode.next].label})\n• Tắt: không gọi Beeknoee API.\n• Dự phòng: chỉ gọi khi toàn bộ tài khoản CLI (Codex / Claude) ≤ ngưỡng giữ lại / bị khoá / hết quota.\n• Ưu tiên: gọi thẳng model Beeknoee API thay vì Codex / Claude CLI.`
    : `Current mode: ${mode.label} (click to switch to ${modes[mode.next].label})\n• Off: never call Beeknoee API.\n• Fallback: auto-switch only when all CLI accounts (Codex / Claude) are ≤ reserve / locked / exhausted.\n• Primary: always use the selected Beeknoee API model instead of Codex / Claude CLI.`
  const settingsTip = isVi ? 'Cài đặt API Key Beeknoee' : 'Beeknoee API settings'
  const catalogTip = isVi
    ? 'Tải lại danh sách model gợi ý từ Beeknoee'
    : 'Refresh suggested models from Beeknoee'
  const addLabel = isVi ? 'Thêm Model ID' : 'Add Model ID'

  function handleAdd(idToAdd?: string) {
    const picked = (idToAdd ?? modelId).trim()
    if (!picked || addPending) return
    onPost({ type: 'addBeeModel', modelId: picked })
    setDraftModel('')
    setMenuOpen(false)
    setAddModalOpen(false)
  }

  return (
    <div class="section">
      <div class="section-title">
        <span class="title-left">
          <BeeknoeeLogo />
          <span
            class={`quota-label${bee.hasApiKey && bee.mode === 'primary' ? ' is-active' : ''}`}
            data-tip={headerTip}
          >
            Beeknoee API
          </span>
          {bee.hasApiKey && (
            <button
              type="button"
              class={`bee-mode-text${mode.cls}${modePending ? ' is-pending' : ''}`}
              data-tip={modeTip}
              aria-label={modeTip}
              disabled={modePending}
              onClick={() => onPost({ type: 'setBeeApiMode', mode: mode.next })}
            >
              {modePending ? <SpinnerIcon /> : mode.label}
            </button>
          )}
        </span>
        <span class="title-right">
          {bee.hasApiKey && bee.account && (
            bee.account.error ? (
              <span class="title-meta bee-err" data-tip={bee.account.error}>
                {t.beeKeyErr}
              </span>
            ) : typeof bee.account.totalVND === 'number' ? (() => {
              const total = bee.account.totalVND
              const isCrit = total < 5000
              const isWarn = !isCrit && total < 20000
              const isLow = isCrit || isWarn
              const openDash = () => onPost({ type: 'openExternalUrl', url: 'https://platform.beeknoee.com' })
              return (
                <>
                  {isLow && (
                    <button
                      type="button"
                      class={`bee-topup-btn${isCrit ? ' crit' : ''}`}
                      data-tip={t.beeLowBalTip}
                      onClick={openDash}
                    >
                      {t.beeTopUp}
                    </button>
                  )}
                  <button
                    type="button"
                    class={`bee-balance${isCrit ? ' crit' : isWarn ? ' warn' : ''}`}
                    data-tip={getBalanceTip(bee.account, t, isLow)}
                    onClick={openDash}
                  >
                    {fmtVnd(total)}
                  </button>
                </>
              )
            })() : null
          )}
          {bee.hasApiKey && hasModels && (
            <button
              type="button"
              class="lock-btn"
              data-tip={addLabel}
              aria-label={addLabel}
              onClick={() => {
                setDraftModel('')
                setAddModalOpen(true)
              }}
            >
              <PlusIcon />
            </button>
          )}
          <button
            type="button"
            class="lock-btn"
            data-tip={settingsTip}
            aria-label={settingsTip}
            onClick={onOpenSettings}
          >
            <SettingsIcon />
          </button>
          <button
            type="button"
            class={`lock-btn${hidePending ? ' is-pending' : ''}`}
            disabled={hidePending}
            data-tip={t.hideBeeCardTip}
            aria-label={t.hideBeeCardTip}
            onClick={() => onPost({ type: 'setBeeShowCard', show: false })}
          >
            {hidePending ? <SpinnerIcon /> : '×'}
          </button>
        </span>
      </div>

      {!bee.hasApiKey ? (
        <div class="bee-empty">
          <span class="muted">{t.beeNoKey}</span>
          <button type="button" class="mini-btn" onClick={onOpenSettings}>
            {t.beeAddKey}
          </button>
        </div>
      ) : (
        <>
          {hasModels && (
            <div class="bee-models-list">
              {bee.models.map((m) => {
                const active = m === bee.activeModel
                const selecting = isPending(`selectBeeModel:${m}`)
                const removing = isPending(`removeBeeModel:${m}`)
                const removeTip = isVi ? `Xoá ${m}` : `Remove ${m}`
                return (
                  <div
                    key={m}
                    class={`bee-model-chip${active ? ' active' : ''}`}
                    data-tip={active
                      ? (isVi ? `Đang chọn: ${m}` : `Active model: ${m}`)
                      : (isVi ? `Bấm để chọn ${m}` : `Click to select ${m}`)}
                    onClick={() => {
                      if (!selecting && !removing && !active) {
                        onPost({ type: 'selectBeeModel', modelId: m })
                      }
                    }}
                  >
                    <span class="bee-model-label">{selecting ? <SpinnerIcon /> : m}</span>
                    <button
                      type="button"
                      class="bee-model-rm"
                      aria-label={removeTip}
                      data-tip={removeTip}
                      disabled={removing}
                      onClick={(e) => {
                        e.stopPropagation()
                        onPost({ type: 'removeBeeModel', modelId: m })
                      }}
                    >
                      {removing ? <SpinnerIcon /> : '×'}
                    </button>
                  </div>
                )
              })}
            </div>
          )}

          {!hasModels && (
            <div class="bee-add-row" ref={wrapRef}>
              <div class="bee-suggest-wrap">
                <input
                  class="text-input bee-model-input"
                  aria-label={addLabel}
                  value={draftModel}
                  onFocus={() => {
                    if (catalog.length > 0) setMenuOpen(true)
                  }}
                  onInput={(e) => {
                    setDraftModel(e.currentTarget.value)
                    if (catalog.length > 0) setMenuOpen(true)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setMenuOpen(false)
                    } else if (e.key === 'Enter' && !e.isComposing) {
                      e.preventDefault()
                      handleAdd()
                    }
                  }}
                  placeholder={isVi
                    ? 'Thêm Model ID đầu tiên (vd: gemini-3.5-flash-lite)'
                    : 'Add first Model ID (e.g. gemini-3.5-flash-lite)'}
                />
                {menuOpen && filteredModels.length > 0 && (
                  <div class="bee-suggest-menu" role="listbox">
                    {filteredModels.map((id) => (
                      <button
                        key={id}
                        type="button"
                        role="option"
                        class="bee-suggest-item"
                        onMouseDown={(e) => {
                          e.preventDefault()
                          handleAdd(id)
                        }}
                      >
                        <span class="bee-suggest-id">{id}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                class={`btn${addPending ? ' is-pending' : ''}`}
                aria-label={addLabel}
                data-tip={addLabel}
                disabled={!modelId || addPending}
                onClick={() => handleAdd()}
              >
                {addPending ? <SpinnerIcon /> : '+'}
              </button>
              <button
                type="button"
                class={`mini-btn mini-icon${catalogPending ? ' is-pending' : ''}`}
                aria-label={catalogTip}
                data-tip={catalogTip}
                disabled={catalogPending}
                onClick={() => {
                  onPost({ type: 'fetchBeeCatalog' })
                  setMenuOpen(true)
                }}
              >
                {catalogPending ? <SpinnerIcon /> : <RefreshIcon />}
              </button>
            </div>
          )}
        </>
      )}

      {addModalOpen && (
        <div
          class="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAddModalOpen(false)
          }}
        >
          <div class="modal-card modal-settings" role="dialog" aria-modal="true">
            <div class="modal-title">{t.beeAddModelTitle}</div>
            <div class="field-group">
              <div class="input-row">
                <input
                  ref={modalInputRef}
                  class="text-input"
                  value={draftModel}
                  onInput={(e) => setDraftModel(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.isComposing) {
                      e.preventDefault()
                      handleAdd()
                    }
                  }}
                  placeholder={t.beeAddModelPlaceholder}
                />
                <button
                  type="button"
                  class={`btn icon-btn${catalogPending ? ' is-pending' : ''}`}
                  data-tip={catalogTip}
                  aria-label={catalogTip}
                  disabled={catalogPending}
                  onClick={() => onPost({ type: 'fetchBeeCatalog' })}
                >
                  {catalogPending ? <SpinnerIcon /> : <RefreshIcon />}
                </button>
              </div>
            </div>

            {catalog.length > 0 && (
              <div class="bee-modal-list" role="listbox">
                {filteredModels.length === 0 ? (
                  <div class="muted bee-modal-empty">
                    {isVi ? 'Không khớp gợi ý — bấm "Thêm" để lưu Model ID bạn vừa nhập.' : 'No matching suggestions — click "Add" to save your typed ID.'}
                  </div>
                ) : (
                  filteredModels.map((id) => {
                    const saved = bee.models.includes(id)
                    return (
                      <button
                        key={id}
                        type="button"
                        role="option"
                        class={`bee-suggest-item${saved ? ' saved' : ''}`}
                        onClick={() => handleAdd(id)}
                      >
                        <span class="bee-suggest-id">{id}</span>
                        {saved && <span class="bee-suggest-tag">✓</span>}
                      </button>
                    )
                  })
                )}
              </div>
            )}

            <div class="modal-actions">
              <button
                type="button"
                class={`btn primary btn-inline${addPending ? ' is-pending' : ''}`}
                disabled={!modelId || addPending}
                onClick={() => handleAdd()}
              >
                {addPending ? <SpinnerIcon /> : t.beeAddModelBtn}
              </button>
              <button type="button" class="btn" onClick={() => setAddModalOpen(false)}>
                {t.beeClose}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
