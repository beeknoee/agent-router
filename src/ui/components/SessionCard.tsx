import { SpinnerIcon } from '../icons'
import type { PanelData, PostMessageFn, WebviewStrings } from '../types'
import { shortSession } from '../utils'

interface SessionCardProps {
  data: PanelData
  t: WebviewStrings
  isPending: (key: string) => boolean
  onPost: PostMessageFn
}

export function SessionCard({ data, t, isPending, onPost }: SessionCardProps) {
  const hasSessions = Array.isArray(data.sessions) && data.sessions.length > 0
  const sessionPending = isPending('selectSession')

  return (
    <div class="section">
      <div class="section-title">
        <span class="title-left">
          <span>{t.sectionSession}</span>
          <span class="info-dot" data-tip={t.sessionAutoHint} aria-label={t.sessionAutoHint}>!</span>
        </span>
        {sessionPending && <SpinnerIcon />}
      </div>
      {hasSessions ? (
        <select
          id="sessionSelect"
          class="session-select"
          disabled={sessionPending}
          value={data.selectedSessionId}
          onChange={(e) => {
            onPost({ type: 'selectSession', sessionId: (e.currentTarget as HTMLSelectElement).value })
          }}
        >
          {data.sessions.map((s) => (
            <option key={s.conversationId} value={s.conversationId}>
              {shortSession(s)}
            </option>
          ))}
        </select>
      ) : (
        <div class="muted">{t.sessionEmpty}</div>
      )}
    </div>
  )
}
