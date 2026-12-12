import { useEffect, useRef, useState } from 'preact/hooks'
import { CopyIcon, DownloadArrowIcon, SpinnerIcon } from '../icons'
import type { PostMessageFn, WebviewStrings } from '../types'

type GuideTab = 'codex' | 'claude'

interface InstallGuideModalProps {
  initialTab: GuideTab
  missing: Record<GuideTab, boolean>
  npmAvailable: boolean
  installingCodex: boolean
  installingClaude: boolean
  t: WebviewStrings
  onClose: () => void
  onPost: PostMessageFn
}

interface CliInstallButtonProps {
  tool: GuideTab
  npmAvailable: boolean
  installing?: boolean
  iconOnly?: boolean
  latest?: string
  t: WebviewStrings
  onPost: PostMessageFn
}

export function CliInstallButton({ tool, npmAvailable, installing, iconOnly, latest, t, onPost }: CliInstallButtonProps) {
  if (!npmAvailable) {
    return (
      <button type="button" class="btn btn-inline" onClick={() => onPost({ type: 'openExternalUrl', url: 'https://nodejs.org' })}>
        {t.cliNeedNodeBtn}
      </button>
    )
  }
  const tip = `${t.cliInstallBtn} ${tool}${latest ? ' v' + latest : ''}`
  return (
    <button type="button" class={iconOnly ? 'btn icon-btn cli-update-icon-btn' : 'btn primary btn-inline'}
      disabled={installing} aria-busy={installing} aria-label={iconOnly ? tip : t.cliInstallNowBtn}
      data-tip={iconOnly ? tip : undefined} onClick={() => onPost({ type: 'updateCliTool', tool })}>
      {installing ? <SpinnerIcon /> : iconOnly ? <DownloadArrowIcon /> : t.cliInstallNowBtn}
    </button>
  )
}

const guides = {
  codex: {
    install: 'npm i -g @openai/codex',
    login: 'codex login',
    docs: 'https://github.com/openai/codex',
  },
  claude: {
    install: 'npm i -g @anthropic-ai/claude-code',
    login: 'claude auth login',
    docs: 'https://docs.anthropic.com/en/docs/claude-code',
  },
}

function CommandStep({ label, command, t }: { label: string; command: string; t: WebviewStrings }) {
  const [copiedAt, setCopiedAt] = useState(0)
  const codeRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!copiedAt) return
    const timer = window.setTimeout(() => setCopiedAt(0), 1500)
    return () => window.clearTimeout(timer)
  }, [copiedAt])

  async function copy() {
    try {
      await navigator.clipboard.writeText(command)
      setCopiedAt(Date.now())
    } catch {
      // Leave the command selected for manual copying if the webview denies clipboard access.
      const selection = window.getSelection()
      if (codeRef.current && selection) selection.selectAllChildren(codeRef.current)
    }
  }

  return (
    <div class="field-group">
      <div class="field-label">{label}</div>
      <div class="saved-key-box">
        <code ref={codeRef}>{command}</code>
        <button type="button" class="btn btn-inline" onClick={copy} aria-live="polite">
          <CopyIcon />{copiedAt ? t.installCopiedBtn : t.installCopyBtn}
        </button>
      </div>
    </div>
  )
}

export function InstallGuideModal({
  initialTab, missing, npmAvailable, installingCodex, installingClaude, t, onClose, onPost,
}: InstallGuideModalProps) {
  const [tab, setTab] = useState(initialTab)
  const guide = guides[tab]
  useEffect(() => {
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [onClose])

  function openUrl(url: string) {
    onPost({ type: 'openExternalUrl', url })
  }

  return (
    <div class="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div class="modal-card modal-settings" role="dialog" aria-modal="true" aria-labelledby="install-guide-title">
        <div class="modal-head">
          <div class="modal-title" id="install-guide-title">{t.installGuideTitle}</div>
          <button type="button" class="modal-close-x" aria-label={t.beeClose} onClick={onClose}>×</button>
        </div>
        <div class="modal-body">{t.installGuideSubtitle}</div>
        <div class="settings-tabs">
          {(['codex', 'claude'] as const).map(cli => (
            <button key={cli} type="button" class={'settings-tab' + (tab === cli ? ' active' : '')}
              aria-pressed={tab === cli} onClick={() => setTab(cli)}>
              {cli === 'codex' ? 'Codex CLI' : t.tabClaudeCli}
            </button>
          ))}
        </div>
        <div class="field-group">
          <div class="field-label">{t.installStepNode}</div>
          <button type="button" class="mini-btn" onClick={() => openUrl('https://nodejs.org')}>nodejs.org</button>
        </div>
        <CommandStep key={guide.install} label={t.installStepPkg} command={guide.install} t={t} />
        <CommandStep key={guide.login} label={t.installStepLogin} command={guide.login} t={t} />
        <div class="modal-actions">
          <button type="button" class="btn" onClick={() => openUrl(guide.docs)}>{t.installOpenDocs}</button>
          {missing[tab] && (
            <CliInstallButton tool={tab} t={t} onPost={onPost} npmAvailable={npmAvailable}
              installing={tab === 'codex' ? installingCodex : installingClaude} />
          )}
          <button type="button" class="btn" onClick={onClose}>{t.beeClose}</button>
        </div>
      </div>
    </div>
  )
}
