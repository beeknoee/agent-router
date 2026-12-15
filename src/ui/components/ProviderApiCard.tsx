import type { HTMLAttributes } from 'preact'
import { ClaudeLogo, OpenAiLogo, PlusIcon, SettingsIcon, SpinnerIcon } from '../icons'
import type { PostMessageFn, Provider, ProviderApiMode, ProviderApiPublicState, WebviewStrings } from '../types'

interface ProviderApiCardProps {
  provider: Provider
  api: ProviderApiPublicState
  t: WebviewStrings
  isVi: boolean
  minimalMode?: boolean
  isPending: (key: string) => boolean
  onPost: PostMessageFn
  onOpenSettings: (provider: Provider) => void
  onOpenAddModel: (provider: Provider) => void
  dragProps?: Pick<HTMLAttributes<HTMLDivElement>,
    'class' | 'draggable' | 'onPointerDownCapture' | 'onDragStart' | 'onDragOver' | 'onDragLeave' | 'onDrop' | 'onDragEnd'>
}

export function ProviderApiCard({
  provider, api, t, isVi, isPending, onPost, onOpenSettings, onOpenAddModel, dragProps,
}: ProviderApiCardProps) {
  const isOpenAi = provider === 'openai'
  const name = isOpenAi ? 'OpenAI' : 'Claude'
  const title = isOpenAi ? t.openaiApiTitle : t.claudeApiTitle
  const modes: Record<ProviderApiMode, { next: ProviderApiMode; label: string; cls: string }> = {
    off: { next: 'fallback', label: t.beeModeOff, cls: 'is-off' },
    fallback: { next: 'priority', label: t.beeModeFallback, cls: 'is-fallback' },
    priority: { next: 'off', label: t.swPriorityName.replace(' Codex', ''), cls: 'is-primary' },
  }
  const mode = modes[api.mode]
  const modeTip = `${t.beeModeLabel} · ${mode.label} → ${modes[mode.next].label}`
  const modePending = isPending('providerApiSetMode')
  const hidePending = isPending('providerApiSetShowCard')
  const hasModels = api.models.length > 0
  const settingsTip = `${t.settingsTitle} · ${name} API`
  const hideTip = t.hideBeeCardTip.replace('Beeknoee', name)
  const addLabel = t.beeAddModelTitle.replace('Beeknoee', name)

  return (
    <div {...dragProps} class={`section${dragProps?.class ? ` ${dragProps.class}` : ''}`}>
      <div class="section-title">
        <span class="title-left">
          {isOpenAi ? <OpenAiLogo /> : <ClaudeLogo />}
          <span
            class={`quota-label${api.hasKey && api.mode === 'priority' ? ' is-active' : ''}`}
            data-tip={`${name} API · ${api.hasKey ? mode.label : t.beeNoKey}`}
          >
            {title}
          </span>
          {api.hasKey && (
            <button
              type="button"
              class={`bee-mode-text ${mode.cls}${modePending ? ' is-pending' : ''}`}
              data-tip={modeTip}
              aria-label={modeTip}
              disabled={modePending}
              onClick={() => onPost({ type: 'providerApiSetMode', provider, mode: mode.next })}
            >
              {modePending ? <SpinnerIcon /> : mode.label}
            </button>
          )}
        </span>
        <span class="title-right">
          {api.hasKey && (
            <span class="api-connected-badge" data-tip={t.apiConnectedLabel}>
              <span class="api-provider-dot" aria-hidden="true" />
              <span class="title-meta">{t.apiConnectedLabel}</span>
            </span>
          )}
          {api.hasKey && hasModels && (
            <button type="button" class="lock-btn" data-tip={addLabel} aria-label={addLabel}
              onClick={() => onOpenAddModel(provider)}>
              <PlusIcon />
            </button>
          )}
          <button type="button" class="lock-btn" data-tip={settingsTip} aria-label={settingsTip}
            onClick={() => onOpenSettings(provider)}>
            <SettingsIcon />
          </button>
          <button
            type="button"
            class={`lock-btn${hidePending ? ' is-pending' : ''}`}
            disabled={hidePending}
            data-tip={hideTip}
            aria-label={hideTip}
            onClick={() => onPost({ type: 'providerApiSetShowCard', provider, showCard: false, show: false })}
          >
            {hidePending ? <SpinnerIcon /> : '×'}
          </button>
        </span>
      </div>

      {!api.hasKey ? (
        <div class="bee-empty">
          <span class="muted">{t.beeNoKey}</span>
          <button type="button" class="mini-btn" onClick={() => onOpenSettings(provider)}>
            {t.beeAddKey}
          </button>
        </div>
      ) : !hasModels ? (
        <div class="bee-add-row">
          <button type="button" class="mini-btn" onClick={() => onOpenAddModel(provider)}>
            + {addLabel}
          </button>
        </div>
      ) : (
        <div class="bee-models-list">
          {api.models.map(modelId => {
            const active = modelId === api.selectedModel
            const selecting = isPending(`providerApiSelectModel:${modelId}`)
            const removing = isPending(`providerApiRemoveModel:${modelId}`)
            const removeTip = isVi ? `Xoá ${modelId}` : `Remove ${modelId}`
            return (
              <div key={modelId} class={`bee-model-chip${active ? ' active' : ''}`}>
                <button
                  type="button"
                  class="bee-model-label"
                  aria-pressed={active}
                  data-tip={active
                    ? (isVi ? `Đang chọn: ${modelId}` : `Active model: ${modelId}`)
                    : (isVi ? `Bấm để chọn ${modelId}` : `Click to select ${modelId}`)}
                  disabled={selecting || removing}
                  onClick={() => {
                    if (!active) onPost({ type: 'providerApiSelectModel', provider, modelId })
                  }}
                >
                  {selecting ? <SpinnerIcon /> : modelId}
                </button>
                <button
                  type="button"
                  class="bee-model-rm"
                  aria-label={removeTip}
                  data-tip={removeTip}
                  disabled={removing}
                  onClick={() => onPost({ type: 'providerApiRemoveModel', provider, modelId })}
                >
                  {removing ? <SpinnerIcon /> : '×'}
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
