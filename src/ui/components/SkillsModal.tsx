import { useEffect } from 'preact/hooks'
import { GitHubIcon, SpinnerIcon, TrashIcon } from '../icons'
import type { AddonId, AddonState, PostMessageFn, WebviewStrings } from '../types'

interface SkillsModalProps {
  addons: AddonState[]
  t: WebviewStrings
  isPending: (key: string) => boolean
  onClose: () => void
  onPost: PostMessageFn
}

const DEFAULT_ADDONS: AddonState[] = [
  { id: 'context7', name: 'Context7', kind: 'mcp', repoUrl: 'https://github.com/upstash/context7', installed: false, enabled: false },
  { id: 'codegraph', name: 'CodeGraph', kind: 'mcp', repoUrl: 'https://github.com/colbymchenry/codegraph', installed: false, enabled: false },
  { id: 'superpowers', name: 'Superpowers', kind: 'plugin', repoUrl: 'https://github.com/obra/superpowers', installed: false, enabled: false },
  { id: 'frontend-design', name: 'Frontend Design', kind: 'skill', repoUrl: 'https://github.com/anthropics/skills/tree/main/skills/frontend-design', installed: false, enabled: false },
]

function descFor(id: AddonId, t: WebviewStrings): string {
  switch (id) {
    case 'context7':
      return t.addonContext7Desc
    case 'codegraph':
      return t.addonCodegraphDesc
    case 'superpowers':
      return t.addonSuperpowersDesc
    case 'frontend-design':
      return t.addonFrontendDesc
  }
}

export function SkillsModal({ addons, t, isPending, onClose, onPost }: SkillsModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const items = addons.length > 0 ? addons : DEFAULT_ADDONS

  return (
    <div
      class="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div class="modal-card modal-settings" role="dialog" aria-modal="true" aria-labelledby="skills-modal-title">
        <div class="modal-head">
          <div class="modal-title-group">
            <div class="modal-title" id="skills-modal-title">
              {t.addonsTitle}
            </div>
            <span class="info-dot" data-tip={t.addonsInfoTip} aria-label={t.addonsInfoTip}>
              !
            </span>
          </div>
          <button type="button" class="modal-close-x" aria-label={t.beeClose} onClick={onClose}>
            ×
          </button>
        </div>

        <div class="modal-body">{t.addonsHint}</div>

        <div class="addon-list">
          {items.map((item) => {
            const toggling = isPending(`toggleAddon:${item.id}`)
            const uninstalling = isPending(`uninstallAddon:${item.id}`)
            const busy = toggling || uninstalling
            const kindLabel = item.kind === 'mcp' ? 'MCP' : item.kind === 'plugin' ? 'Plugin' : 'Skill'
            return (
              <div key={item.id} class="addon-card">
                <div class="addon-head">
                  <span class="addon-title-group">
                    <span class="addon-name">{item.name}</span>
                    <span class={`addon-kind kind-${item.kind}`}>{kindLabel}</span>
                    <button
                      type="button"
                      class="addon-repo-btn"
                      data-tip={t.addonOpenRepoTip}
                      aria-label={t.addonOpenRepoTip}
                      onClick={() => onPost({ type: 'openExternalUrl', url: item.repoUrl })}
                    >
                      <GitHubIcon />
                    </button>
                  </span>
                  <span class="addon-actions">
                    {item.installed && item.kind !== 'mcp' && (
                      <button
                        type="button"
                        class={`trash-btn${uninstalling ? ' is-pending' : ''}`}
                        disabled={busy}
                        data-tip={t.addonUninstallTip}
                        aria-label={t.addonUninstallTip}
                        onClick={() => onPost({ type: 'uninstallAddon', addonId: item.id })}
                      >
                        {uninstalling ? <SpinnerIcon /> : <TrashIcon />}
                      </button>
                    )}
                    <button
                      type="button"
                      class={`toggle${item.enabled ? ' on' : ''}${toggling ? ' is-pending' : ''}`}
                      disabled={busy}
                      onClick={() => onPost({ type: 'toggleAddon', addonId: item.id, enable: !item.enabled })}
                    />
                  </span>
                </div>
                <div class="addon-desc">{descFor(item.id, t)}</div>
                {item.error && <div class="modal-feedback err">{item.error}</div>}
              </div>
            )
          })}
        </div>

        <div class="modal-actions">
          <button type="button" class="btn" onClick={onClose}>
            {t.beeClose}
          </button>
        </div>
      </div>
    </div>
  )
}
