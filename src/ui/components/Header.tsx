import { PlusIcon, RefreshIcon, SettingsIcon, SpinnerIcon } from '../icons'
import type { Lang, PanelData, PostMessageFn, WebviewStrings } from '../types'

interface HeaderProps {
  data: PanelData
  lang: Lang
  t: WebviewStrings
  isVi: boolean
  accountCount: number
  isPending: (key: string) => boolean
  onOpenSettings: () => void
  onPost: PostMessageFn
}

export function Header({ data, t, isVi, accountCount, isPending, onOpenSettings, onPost }: HeaderProps) {
  let badgeClass = 'badge ok'
  let badgeText: string = t.badgeOn
  if (data.codexStatus === 'missing') {
    badgeClass = 'badge err'
    badgeText = t.badgeMissing
  } else if (data.codexStatus === 'login') {
    badgeClass = 'badge warn'
    badgeText = t.badgeLogin
  } else if (data.offState === 'disabled') {
    badgeClass = 'badge warn'
    badgeText = t.badgeOff
  } else if (data.offState === 'auto') {
    badgeClass = 'badge warn'
    badgeText = t.badgeAuto
  }

  const addAcctTip = isVi
    ? 'Thêm tài khoản / workspace Codex mới (tự chuyển khi hết quota)'
    : 'Add another Codex account / workspace (auto-failover)'

  const addPending = isPending('addCodexAccount')

  return (
    <div class="header">
      <div class="title">
        Agent Router <span class={badgeClass}>{badgeText}</span>
      </div>
      <div class="header-actions">
        <button
          type="button"
          class="btn icon-btn"
          data-tip={t.settingsTip}
          aria-label={t.settingsTip}
          onClick={onOpenSettings}
        >
          <SettingsIcon />
        </button>
        {data.codexStatus !== 'missing' && accountCount < 10 && (
          <button
            type="button"
            class={`btn icon-btn${addPending ? ' is-pending' : ''}`}
            disabled={data.authBusy !== 'idle' || addPending}
            data-tip={addAcctTip}
            aria-label={addAcctTip}
            onClick={() => onPost({ type: 'addCodexAccount' })}
          >
            {addPending ? <SpinnerIcon /> : <PlusIcon />}
          </button>
        )}
        <button
          type="button"
          class={`btn icon-btn${data.refreshing ? ' spinning' : ''}`}
          id="btnRefresh"
          data-tip={t.refresh}
          aria-label={t.refresh}
          onClick={() => onPost({ type: 'refresh' })}
        >
          <RefreshIcon />
        </button>
      </div>
    </div>
  )
}
