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
  minimalMode?: boolean
  isPending: (key: string) => boolean
  onPost: PostMessageFn
}

export function QuotaRingItem({ pct, label, tip }: { pct: number; label: string; tip: string }) {
  return (
    <span class="agy-ring-item" data-tip={tip}>
      <QuotaRing pct={pct} tone={barClass(pct)} size={15} />
      <span class="agy-ring-meta">
        <span class="agy-ring-pct">{pct}%</span>
        <span class="agy-ring-lbl">{label}</span>
      </span>
    </span>
  )
}

export function AgyQuotaCard({ data, t, agyLogo, now, isCompact, minimalMode, isPending, onPost }: AgyQuotaCardProps) {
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
  const updatedTip = minimalMode && agyTimeStr ? `\n${t.updatedAtTip}${agyTimeStr}` : ''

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

  const compactRings = (minimalMode || isCompact) && buckets.length > 0 && (
    <div class={minimalMode ? 'agy-compact-line minimal-rings' : 'agy-compact-line'}>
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
                <QuotaRingItem
                  key={b.id || b.label}
                  pct={b.remainingPct}
                  label={shortWinLabel(b.label, t)}
                  tip={tip + updatedTip}
                />
              )
            })}
          </div>
        </Fragment>
      ))}
    </div>
  )

  return (
    <div class={minimalMode ? 'section is-minimal' : 'section'}>
      <div class={minimalMode ? 'section-title minimal-quota-row' : 'section-title'}>
        <span class="title-left">
          {!minimalMode && <span class={`quota-label${agyQuotaCls}`} data-tip={agyQuotaTip}>Antigravity</span>}
          <img class="brand-logo" src={agyLogo} alt="Antigravity" data-tip={minimalMode ? agyQuotaTip : 'Antigravity'} />
        </span>
        {minimalMode ? compactRings : (
          <span class="title-right">
            {agyTimeStr && (
              <span class="title-meta" data-tip={`${t.updatedAtTip}${agyTimeStr}`}>
                <ClockIcon />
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
        )}
      </div>

      {buckets.length === 0 ? (
        <div class="muted">{data.agyLimits?.error || t.agyNoData}</div>
      ) : minimalMode ? null : isCompact ? compactRings : (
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
