import { useEffect, useState } from 'preact/hooks'
import { HistoryIcon, SpinnerIcon } from '../icons'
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

  const scopes = [
    ['session', t.tabSession], ['account', t.tabAccount], ['all', t.tabAll], ['history', t.scopeHistory],
  ] as const

  return (
    <div class={minimalMode ? 'section is-minimal-token' : 'section'}>
      <div class="section-title token-heading">
        <span class="title-left">
          <span>{t.sectionTokens}</span>
          <span class="info-dot" data-tip={tokenFormulaTip} aria-label={tokenFormulaTip}>!</span>
        </span>
        <div class="tabs">
          {scopes.map(([scope, label]) => {
            const active = scope === data.tokenScope
            const pending = isPending(`setScope:${scope}`)
            return (
              <button key={scope} type="button" class={`tab${active ? ' active' : ''}${pending ? ' is-pending' : ''}`}
                data-tip={scope === 'history' ? label : undefined}
                aria-pressed={active} aria-label={label} disabled={pending} onClick={() => onPost({ type: 'setScope', scope })}>
                {pending ? <SpinnerIcon /> : scope === 'history' ? <HistoryIcon /> : label}
              </button>
            )
          })}
        </div>
      </div>

      {data.tokenScope === 'history' ? (
        data.recentCalls?.length ? (
          <ul class="history-list">
            {data.recentCalls.slice(0, 10).map((r, index) => {
              const task = r.task || 'codex_delegate'
              const duration = `${Math.max(1, Math.round(r.ms / 1000))}s`
              const date = new Date(r.ts)
              const time = Number.isNaN(date.getTime()) ? '—' : date.toTimeString().slice(0, 5)
              let account = data.codexAccounts?.find(slot => slot.id === r.account)?.label || r.account
              if (r.account === 'bee-api') account = 'Bee'
              else if (r.account === 'claude-cli' || r.account.startsWith('claude:')) account = 'Claude'
              else if (!account || account === 'default') account = '#1'
              const modelDetails = [r.tier, r.mode].filter(Boolean).join(' · ')
              const tip = [
                `${t.runningTaskLabel}${task}`,
                `${t.colModel}: ${r.model || '—'}${modelDetails ? ` (${modelDetails})` : ''}`,
                `${t.accountLabel}${account}${r.account && account !== r.account ? ` (${r.account})` : ''}`,
                `${t.sectionTokens}: ${r.fresh} ${t.colFresh} / ${r.cached} ${t.colCache}`,
                `${isVi ? 'Thời lượng' : 'Duration'}: ${duration}`,
                `${isVi ? 'Trạng thái' : 'Status'}: ${r.ok ? 'OK' : 'Error'}`,
              ].join('\n')
              return (
                <li key={`${r.ts}-${index}`} class="history-item" tabIndex={0} data-tip={tip} aria-label={`${tip}\n${time}`}>
                  <span class={`history-dot ${r.ok ? 'ok' : 'err'}`} />
                  <span class="history-task">{task}</span>
                  <span class="history-acct">{account}</span>
                  <span class="history-meta">{duration}</span>
                  <time class="history-meta" dateTime={r.ts}>{time}</time>
                </li>
              )
            })}
          </ul>
        ) : <div class="muted">{t.noHistoryYet}</div>
      ) : !hasRows ? (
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
