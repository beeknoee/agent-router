import { Fragment } from 'preact'
import { ClockIcon, QuotaRing, SpinnerIcon } from '../icons'
import type { AgyBucket, PanelData, PostMessageFn, WebviewStrings } from '../types'
import {
  agyBucketGroup,
  agyBucketLabel,
  barClass,
  hhmm,
  leftText,
  resetLabel,
  shortGroupLabel,
  shortWinLabel,
} from '../utils'

interface AgyQuotaCardProps {
  data: PanelData
  t: WebviewStrings
  agyLogo: string
  now: number
  isCompact: boolean
  isPending: (key: string) => boolean
  onPost: PostMessageFn
}

export function AgyQuotaCard({ data, t, agyLogo, now, isCompact, isPending, onPost }: AgyQuotaCardProps) {
  const buckets = data.agyLimits && Array.isArray(data.agyLimits.buckets) ? data.agyLimits.buckets : []
  const agyMinPct = buckets.length > 0 ? Math.min(...buckets.map((b) => b.remainingPct)) : null
  const agyQuotaCls =
    agyMinPct === null ? '' : agyMinPct <= 10 ? ' crit-blink' : agyMinPct <= 20 ? ' warn-blink' : ''
  const agyQuotaTip =
    agyMinPct !== null && agyMinPct <= 20
      ? `${t.agyQuotaLowPrefix}${agyMinPct}${t.agyQuotaLowSuffix}`
      : t.agyQuotaTip
  const agyTimeStr = data.agyLimits && data.agyLimits.at ? hhmm(data.agyLimits.at) : ''
  const compactPending = isPending('setCompact:agy')

  const grouped: Array<[string, AgyBucket[]]> = []
  const groupIndex = new Map<string, number>()
  for (const b of buckets) {
    const gName = agyBucketGroup(b, t)
    const normalized: AgyBucket = { ...b, label: agyBucketLabel(b, t) }
    const existing = groupIndex.get(gName)
    if (existing === undefined) {
      groupIndex.set(gName, grouped.length)
      grouped.push([gName, [normalized]])
    } else {
      grouped[existing][1].push(normalized)
    }
  }

  return (
    <div class="section">
      <div class="section-title">
        <span class="title-left">
          <span class={`quota-label${agyQuotaCls}`} data-tip={agyQuotaTip}>Quota</span>{' '}
          <img class="brand-logo" src={agyLogo} alt="Antigravity" data-tip="Antigravity" />
        </span>
        <span class="title-right">
          {agyTimeStr && (
            <span class="title-meta" data-tip={`${t.updatedAtTip}${agyTimeStr}`}>
              <ClockIcon />
              {agyTimeStr}
            </span>
          )}
          <button
            type="button"
            class={`collapse-btn${compactPending ? ' is-pending' : ''}`}
            disabled={compactPending}
            data-tip={isCompact ? t.expandTip : t.compactTip}
            onClick={() => onPost({ type: 'setCompact', card: 'agy', compact: !isCompact })}
          >
            {compactPending ? <SpinnerIcon /> : isCompact ? '▾' : '▴'}
          </button>
        </span>
      </div>

      {buckets.length === 0 ? (
        <div class="muted">{data.agyLimits?.error || t.agyNoData}</div>
      ) : isCompact ? (
        <div class="agy-compact-line">
          {grouped.map(([groupName, list], idx) => (
            <Fragment key={groupName}>
              {idx > 0 && <span class="agy-compact-divider" aria-hidden="true" />}
              <div class="agy-compact-group">
                <span class="agy-compact-name" data-tip={groupName}>
                  {shortGroupLabel(groupName)}
                </span>
                {list.map((b) => {
                  const tip = `${groupName} · ${b.label}: ${leftText(b.remainingPct, t)} · ${resetLabel(b.resetsAt, now, t)}`
                  return (
                    <span key={b.id || b.label} class="agy-ring-chip" data-tip={tip}>
                      <QuotaRing pct={b.remainingPct} tone={barClass(b.remainingPct)} size={15} />
                      <span class="agy-ring-meta">
                        <span class="agy-ring-pct">{b.remainingPct}%</span>
                        <span class="agy-ring-win">{shortWinLabel(b.label, t)}</span>
                      </span>
                    </span>
                  )
                })}
              </div>
            </Fragment>
          ))}
        </div>
      ) : (
        grouped.map(([groupName, list]) => (
          <div key={groupName}>
            <div class="group-label">{groupName}</div>
            {list.map((b) => {
              const tip = `${groupName} · ${b.label}: ${leftText(b.remainingPct, t)} · ${resetLabel(b.resetsAt, now, t)}`
              return (
                <div key={b.id || b.label} class="agy-exp-row" data-tip={tip}>
                  <div class="agy-exp-left">
                    <span class="agy-exp-title">{b.label}</span>
                    <span class="agy-exp-sub">{resetLabel(b.resetsAt, now, t)}</span>
                  </div>
                  <div class="agy-exp-right">
                    <span>{leftText(b.remainingPct, t)}</span>
                    <QuotaRing pct={b.remainingPct} tone={barClass(b.remainingPct)} size={16} />
                  </div>
                </div>
              )
            })}
          </div>
        ))
      )}
    </div>
  )
}
