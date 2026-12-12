import { useEffect, useState } from 'preact/hooks'
import { SpinnerIcon } from '../icons'
import type { PanelData, PostMessageFn, WebviewStrings } from '../types'
import { fmtNum } from '../utils'

interface TokenTableProps {
  data: PanelData
  t: WebviewStrings
  isVi: boolean
  minimalMode?: boolean
  isPending: (key: string) => boolean
  onPost: PostMessageFn
}

export function TokenTable({ data, t, isVi, minimalMode, isPending, onPost }: TokenTableProps) {
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    if (minimalMode) setExpanded(false)
  }, [minimalMode])

  const toggleTip = isVi
    ? (expanded ? 'Bấm để thu gọn' : 'Bấm để xem chi tiết từng model')
    : (expanded ? 'Click to collapse' : 'Click to show per-model breakdown')
  const toggleExpanded = () => setExpanded(v => !v)
  const tokenFormulaTip = isVi
    ? 'Vào: tổng token đầu vào (gồm cache)\nCache: token đọc từ bộ nhớ đệm\nRa: token đầu ra\nSuy: token suy luận (reasoning)'
    : 'In: total input tokens (including cached)\nCache: cached input tokens\nOut: output tokens\nReas.: reasoning tokens'

  const firstColLabel = data.tokenScope === 'account' ? t.colAcct : t.colModel
  const colIn = t.colIn
  const colOut = t.colOut
  const colReas = t.colReas
  const tipIn = isVi ? 'Tổng token đầu vào (input)' : 'Total input tokens'
  const tipCache = isVi ? 'Token đọc từ bộ nhớ đệm (cached input)' : 'Cached input tokens'
  const tipOut = isVi ? 'Token đầu ra (output)' : 'Output tokens'
  const tipReas = isVi ? 'Token suy luận (reasoning)' : 'Reasoning tokens'
  const tipCalls = isVi ? 'Số lần gọi Codex' : 'Total Codex calls'

  const hasRows = Boolean(data.ledger && data.ledger.rows.length > 0)
  const totIn = data.ledger
    ? typeof data.ledger.totalInput === 'number'
      ? data.ledger.totalInput
      : data.ledger.totalFresh
    : 0
  const totOut = data.ledger && typeof data.ledger.totalOutput === 'number' ? data.ledger.totalOutput : 0
  const totReas = data.ledger && typeof data.ledger.totalReasoning === 'number' ? data.ledger.totalReasoning : 0

  const sessionTabPending = isPending('setScope:session')
  const accountTabPending = isPending('setScope:account')
  const allTabPending = isPending('setScope:all')

  return (
    <div class={minimalMode ? 'section is-minimal-token' : 'section'}>
      <div class="section-title">
        <span class="title-left">
          <span>{t.sectionTokens}</span>
          <span class="info-dot" data-tip={tokenFormulaTip} aria-label={tokenFormulaTip}>!</span>
        </span>
        <div class="tabs">
          <button
            type="button"
            class={`tab${data.tokenScope === 'session' ? ' active' : ''}${sessionTabPending ? ' is-pending' : ''}`}
            disabled={sessionTabPending}
            onClick={() => onPost({ type: 'setScope', scope: 'session' })}
          >
            {sessionTabPending ? <SpinnerIcon /> : t.tabSession}
          </button>
          <button
            type="button"
            class={`tab${data.tokenScope === 'account' ? ' active' : ''}${accountTabPending ? ' is-pending' : ''}`}
            disabled={accountTabPending}
            onClick={() => onPost({ type: 'setScope', scope: 'account' })}
          >
            {accountTabPending ? <SpinnerIcon /> : t.tabAccount}
          </button>
          <button
            type="button"
            class={`tab${data.tokenScope === 'all' ? ' active' : ''}${allTabPending ? ' is-pending' : ''}`}
            disabled={allTabPending}
            onClick={() => onPost({ type: 'setScope', scope: 'all' })}
          >
            {allTabPending ? <SpinnerIcon /> : t.tabAll}
          </button>
        </div>
      </div>

      {!hasRows ? (
        <div class="muted">
          {t.noCallsPrefix}
          {data.tokenScope === 'session' ? t.noCallsSession : t.noCallsAll}
        </div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>{firstColLabel}</th>
              <th data-tip={tipIn}>{colIn}</th>
              <th data-tip={tipCache}>{t.colCache}</th>
              <th data-tip={tipOut}>{colOut}</th>
              <th data-tip={tipReas}>{colReas}</th>
              <th data-tip={tipCalls}>{t.colCalls}</th>
            </tr>
          </thead>
          <tbody>
            {(!minimalMode || expanded) && data.ledger.rows.map((r) => {
              const vIn = typeof r.input === 'number' ? r.input : r.fresh || 0
              const vOut = typeof r.output === 'number' ? r.output : 0
              const vReas = typeof r.reasoning === 'number' ? r.reasoning : 0
              return (
                <tr key={r.model}>
                  <td data-tip={r.model}>{r.model}</td>
                  <td>{fmtNum(vIn)}</td>
                  <td>{fmtNum(r.cached)}</td>
                  <td>{fmtNum(vOut)}</td>
                  <td>{fmtNum(vReas)}</td>
                  <td>{r.calls}</td>
                </tr>
              )
            })}
            <tr
              class={minimalMode ? 'total-row token-total-toggle' : 'total'}
              role={minimalMode ? 'button' : undefined}
              tabIndex={minimalMode ? 0 : undefined}
              aria-expanded={minimalMode ? expanded : undefined}
              data-tip={minimalMode ? toggleTip : undefined}
              onClick={minimalMode ? toggleExpanded : undefined}
              onKeyDown={minimalMode ? (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  if (!event.repeat) toggleExpanded()
                }
              } : undefined}
            >
              <td>
                {t.rowTotal}
                {minimalMode && <> ({data.ledger.rows.length}) <span class="token-total-chevron" aria-hidden="true">{expanded ? '▴' : '▾'}</span></>}
              </td>
              <td>{fmtNum(totIn)}</td>
              <td>{fmtNum(data.ledger.totalCached)}</td>
              <td>{fmtNum(totOut)}</td>
              <td>{fmtNum(totReas)}</td>
              <td>{data.ledger.totalCalls}</td>
            </tr>
          </tbody>
        </table>
      )}
    </div>
  )
}
