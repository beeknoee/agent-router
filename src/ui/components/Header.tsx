import { CompactOffIcon, CompactOnIcon, GitHubIcon, PuzzleIcon, RefreshIcon } from '../icons'
import type { PanelData, PostMessageFn, WebviewStrings } from '../types'

interface HeaderProps {
  data: PanelData
  t: WebviewStrings
  onOpenSkills: () => void
  onPost: PostMessageFn
}

export function Header({ data, t, onOpenSkills, onPost }: HeaderProps) {
  const minimalModeTip = data.minimalMode ? t.minimalModeOnTip : t.minimalModeTip
  const plugin = data.updates?.plugin
  return (
    <div class="header">
      <div class="title">
        Agent Router
        {plugin?.hasUpdate && (
          <button type="button" class="btn update-badge"
            data-tip={`${t.updateAvailableTip}: v${plugin.latest}`}
            aria-label={`${t.updateAvailableTip}: v${plugin.latest}`}
            onClick={() => onPost({ type: 'openExternalUrl', url: plugin.releaseUrl || 'https://github.com/beeknoee/agent-router/releases/latest' })}>
            v{plugin.latest}
          </button>
        )}
      </div>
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
          class={`btn icon-btn${data.minimalMode ? ' is-active-green' : ''}`}
          data-tip={minimalModeTip}
          aria-label={minimalModeTip}
          aria-pressed={Boolean(data.minimalMode)}
          onClick={() => onPost({ type: 'setMinimalMode', enabled: !data.minimalMode })}
        >
          {data.minimalMode ? <CompactOnIcon /> : <CompactOffIcon />}
        </button>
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
