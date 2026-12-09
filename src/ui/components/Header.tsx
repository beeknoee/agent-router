import { GitHubIcon, PlusIcon, PuzzleIcon, RefreshIcon, SettingsIcon, SpinnerIcon } from '../icons'
import type { Lang, PanelData, PostMessageFn, WebviewStrings } from '../types'

interface HeaderProps {
  data: PanelData
  lang: Lang
  t: WebviewStrings
  isVi: boolean
  accountCount: number
  isPending: (key: string) => boolean
  onOpenSkills: () => void
  onOpenSettings: () => void
  onPost: PostMessageFn
}

export function Header({ data, t, isVi, accountCount, isPending, onOpenSkills, onOpenSettings, onPost }: HeaderProps) {
  const addAcctTip = isVi
    ? 'Thêm tài khoản / workspace Codex mới (tự chuyển khi hết quota)'
    : 'Add another Codex account / workspace (auto-failover)'

  const addPending = isPending('addCodexAccount')

  return (
    <div class="header">
      <div class="title">Agent Router</div>
      <div class="header-actions">
        <button
          type="button"
          class="btn icon-btn"
          data-tip={t.githubTip}
          aria-label={t.githubTip}
          onClick={() => onPost({ type: 'openExternalUrl', url: 'https://github.com/beeknoee/agent-router' })}
        >
          <GitHubIcon />
        </button>
        <button
          type="button"
          class="btn icon-btn"
          data-tip={t.addonsTip}
          aria-label={t.addonsTip}
          onClick={onOpenSkills}
        >
          <PuzzleIcon />
        </button>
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
