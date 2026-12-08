import { useEffect, useState } from 'preact/hooks'
import { SpinnerIcon } from '../icons'
import type { PostMessageFn, RecentSession, RunningTask, WebviewStrings } from '../types'

interface RunningCardProps {
  running: RunningTask[]
  sessions: RecentSession[]
  t: WebviewStrings
  isPending: (key: string) => boolean
  onPost: PostMessageFn
}

export function RunningCard({ running, sessions, t, isPending, onPost }: RunningCardProps) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (running.length === 0) return
    setNow(Date.now())
    const timer = window.setInterval(() => {
      setNow(Date.now())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [running.length])

  if (running.length === 0) return null

  const sessionTitleById = new Map<string, string>()
  for (const s of sessions) {
    if (s && s.conversationId) {
      sessionTitleById.set(s.conversationId, s.title || s.conversationId.slice(0, 8))
    }
  }

  const runningTitle = `${t.runningTitle} (${running.length})`

  return (
    <div class="section">
      <div class="section-title">
        <span class="title-left">
          <span>{runningTitle}</span>
        </span>
      </div>
      <div class="running-list">
        {running.map((r) => {
          const sec = Math.max(0, Math.floor((now - r.startedAt) / 1000))
          const taskName = r.task || 'codex_delegate'
          const sessName = r.session ? sessionTitleById.get(r.session) || r.session.slice(0, 8) : ''
          const modelInfo = `${r.model || ''}${r.tier ? ` (${r.tier})` : ''}`
          const mainLabel = `${taskName} (${r.tier} · ${r.model})`
          const tipLines = [
            `${t.runningTaskLabel}${taskName}`,
            `Model: ${modelInfo || '—'}`,
          ]
          if (sessName) {
            tipLines.push(`${t.runningSessionLabel}${sessName}`)
          }
          const tip = tipLines.join('\n')
          const stopping = isPending(`cancelRunningTask:${r.id}`)

          return (
            <div key={r.id || `${r.startedAt}-${taskName}`} class="running-item" data-tip={tip}>
              <div class="running-left">
                <span class="running-dot" />
                <span class="running-text">
                  {mainLabel}
                  {sessName && <span class="muted"> · {sessName}</span>}
                </span>
              </div>
              <div class="running-right">
                <span class="running-elapsed">{sec}s</span>
                <button
                  type="button"
                  class={`running-stop-btn${stopping ? ' is-pending' : ''}`}
                  disabled={stopping}
                  data-tip={t.stopTaskTip}
                  aria-label={t.stopTaskTip}
                  onClick={(e) => {
                    e.stopPropagation()
                    onPost({ type: 'cancelRunningTask', runId: r.id })
                  }}
                >
                  {stopping ? <SpinnerIcon /> : '×'}
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
