import { useEffect, useState } from 'preact/hooks'
import { BeeknoeeLogo, ClaudeLogo, CodexLogoIcon, HistoryIcon, OpenAiLogo } from '../icons'
import type { PanelData, PostMessageFn, WebviewStrings } from '../types'
import { fmtNum } from '../utils'

function parseTokenModel(raw: string) {
  if (raw.startsWith('claude:')) return { icon: <ClaudeLogo />, label: raw.slice(7) }
  if (raw.startsWith('bee:')) return { icon: <BeeknoeeLogo />, label: raw.slice(4) }
  if (raw.startsWith('openai:')) return { icon: <OpenAiLogo />, label: raw.slice(7) }
  if (/^claude-/i.test(raw)) return { icon: <ClaudeLogo />, label: raw }
  return { icon: <CodexLogoIcon />, label: raw }
}

interface TokenTableProps {
  data: PanelData
  t: WebviewStrings
  isVi: boolean
  minimalMode?: boolean
  onPost: PostMessageFn
}

export function TokenTable({ data, t, isVi, minimalMode, onPost }: TokenTableProps) {
  const [localScope, setLocalScope] = useState<PanelData['tokenScope']>()
  const activeScope = localScope ?? data.tokenScope
  const ledger = (activeScope !== 'history' ? data.tokensByScope?.[activeScope] : undefined) ?? data.tokens ?? data.ledger
  // Ignore older snapshots until the host echoes the latest click.
  useEffect(() => {
    setLocalScope(scope => scope === data.tokenScope ? undefined : scope)
  }, [data])

  useEffect(() => {
    if (localScope === undefined) return
    const timeout = setTimeout(() => setLocalScope(undefined), 5000)
    return () => clearTimeout(timeout)
  }, [localScope])

  function selectScope(scope: PanelData['tokenScope']) {
    setLocalScope(scope)
    onPost({ type: 'setScope', scope })
  }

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

  const firstColLabel = activeScope === 'account' ? t.colAcct : t.colModel
  const colIn = t.colIn
  const colOut = t.colOut
  const colReas = t.colReas
  const tipIn = isVi ? 'Tổng token đầu vào (input)' : 'Total input tokens'
  const tipCache = isVi ? 'Token đọc từ bộ nhớ đệm (cached input)' : 'Cached input tokens'
  const tipOut = isVi ? 'Token đầu ra (output)' : 'Output tokens'
  const tipReas = isVi ? 'Token suy luận (reasoning)' : 'Reasoning tokens'

  const hasRows = Boolean(ledger?.rows.length)
  const totIn = ledger?.totalInput ?? ledger?.totalFresh ?? 0
  const totOut = ledger?.totalOutput ?? 0
  const totReas = ledger?.totalReasoning ?? 0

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
            const active = scope === activeScope
            return (
              <button key={scope} type="button" class={`tab${active ? ' active' : ''}`}
                data-tip={scope === 'history' ? label : undefined}
                aria-pressed={active} aria-label={label} onClick={() => selectScope(scope)}>
                {scope === 'history' ? <HistoryIcon /> : label}
              </button>
            )
          })}
        </div>
      </div>

      {activeScope === 'history' ? (
        data.recentCalls?.length ? (
          <ul class="history-list">
            {data.recentCalls.slice(0, 10).map((r, index) => {
              const task = r.task || 'codex_delegate'
              const duration = `${Math.max(1, Math.round(r.ms / 1000))}s`
              const date = new Date(r.ts)
              const time = Number.isNaN(date.getTime()) ? '—' : date.toTimeString().slice(0, 5)
              let account = data.codexAccounts?.find(slot => slot.id === r.account)?.label || r.account
              if (r.account === 'bee-api') account = 'Bee'
              else if (r.account === 'openai-api') account = 'OpenAI API'
              else if (r.account === 'claude-api') account = 'Claude API'
              else if (r.account === 'claude-cli' || r.account.startsWith('claude:')) account = 'Claude'
              // The default account was removed, so #1 is now a different account.
              else if (!account || account === 'default') account = 'Codex'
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
          {activeScope === 'session' ? t.noCallsSession : t.noCallsAll}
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
              <th data-tip={t.tipCalls}>{t.colCalls}</th>
            </tr>
          </thead>
          <tbody>
            {(!minimalMode || expanded) && ledger.rows.map((r) => {
              const vIn = typeof r.input === 'number' ? r.input : r.fresh || 0
              const vOut = typeof r.output === 'number' ? r.output : 0
              const vReas = typeof r.reasoning === 'number' ? r.reasoning : 0
              const parsed = activeScope === 'account' ? null : parseTokenModel(r.model)
              const displayLabel = parsed ? parsed.label : r.model
              return (
                <tr key={r.model}>
                  <td data-tip={displayLabel}>
                    {parsed ? (
                      <span class="token-model-cell">
                        <span class="token-model-icon" aria-hidden="true">{parsed.icon}</span>
                        <span class="token-model-name">{displayLabel}</span>
                      </span>
                    ) : displayLabel}
                  </td>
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
                {minimalMode && <> ({ledger.rows.length}) <span class="token-total-chevron" aria-hidden="true">{expanded ? '▴' : '▾'}</span></>}
              </td>
              <td>{fmtNum(totIn)}</td>
              <td>{fmtNum(ledger.totalCached)}</td>
              <td>{fmtNum(totOut)}</td>
              <td>{fmtNum(totReas)}</td>
              <td>{ledger.totalCalls}</td>
            </tr>
          </tbody>
        </table>
      )}
    </div>
  )
}
