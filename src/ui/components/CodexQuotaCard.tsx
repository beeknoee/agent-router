import { useEffect, useRef, useState } from 'preact/hooks'
import { ClockIcon, CodexLogoIcon, LockClosedIcon, LockOpenIcon, LoginIcon, LogoutIcon, PlusIcon, SpinnerIcon } from '../icons'
import type { CodexAccountSlot, CodexWin, PanelData, PostMessageFn, WebviewStrings } from '../types'
import { barClass, cap, codexLeftPct, hhmm, leftText, resetLabel, shortWinLabel, winName } from '../utils'

interface CodexQuotaCardProps {
  slot: CodexAccountSlot
  slotIdx: number
  hasMulti: boolean
  data: PanelData
  t: WebviewStrings
  isVi: boolean
  codexLogo: string
  now: number
  isCompact: boolean
  warnThreshold: number
  isPending: (key: string) => boolean
  onPost: PostMessageFn
  onRequestReset: (accountId: string) => void
}

export function CodexQuotaCard({
  slot,
  slotIdx,
  hasMulti,
  data,
  t,
  isVi,
  codexLogo: _codexLogo,
  now,
  isCompact,
  warnThreshold,
  isPending,
  onPost,
  onRequestReset,
}: CodexQuotaCardProps) {
  const [actionsOpen, setActionsOpen] = useState(false)
  const actionsWrapRef = useRef<HTMLSpanElement>(null)

  const displayNum = slotIdx + 1
  const displayTitle = hasMulti ? `${displayNum}. Quota` : 'Quota'
  const displayTag = `#${displayNum}`
  const slotLimits = slot.limits || { at: 0, plan: '' }
  const slotWins = [slotLimits.p, slotLimits.s].filter((w): w is CodexWin => Boolean(w))
  const slotMinPct = slotWins.length > 0 ? Math.min(...slotWins.map((w) => codexLeftPct(w, now))) : null

  let slotQuotaCls = slot.isActive && !slot.locked ? ' is-active' : ''
  if (slotMinPct !== null) {
    if (slotMinPct <= 10) slotQuotaCls = ' crit-blink'
    else if (slotMinPct <= warnThreshold) slotQuotaCls = ' warn-blink'
  }

  const canSelect = hasMulti && !slot.isActive && !slot.locked && slot.status === 'ok'
  const slotQuotaTip = slot.locked
    ? isVi
      ? `Tài khoản ${displayTag} đang bị khoá (plugin không sử dụng)`
      : `Account ${displayTag} is locked (skipped by plugin)`
    : slot.isActive
      ? isVi
        ? `Đang dùng tài khoản ${displayTag}`
        : `Active Codex account (${displayTag})`
      : canSelect
        ? isVi
          ? `Bấm để chuyển sang dùng tài khoản ${displayTag}`
          : `Click to switch active account to ${displayTag}`
        : slotMinPct !== null && slotMinPct <= warnThreshold
          ? `${t.codexQuotaLowPrefix}${slotMinPct}${t.codexQuotaLowSuffix}`
          : t.codexQuotaTip

  const acct = slot.account || {}
  const planText = cap(acct.plan || slotLimits.plan || '')
  const acctLines = [
    `Codex · ${displayTag}${slot.isActive && !slot.locked ? (isVi ? ' (Đang dùng)' : ' (Active)') : ''}`,
  ]
  if (slot.status === 'missing') {
    acctLines.push(t.accountMissing)
  } else if (slot.status === 'login') {
    acctLines.push(t.accountNotSignedIn)
  } else {
    if (acct.email) acctLines.push(t.accountLabel + acct.email)
    else if (acct.name) acctLines.push(t.accountLabel + acct.name)
    else if (acct.authMode === 'apikey') acctLines.push(t.accountApiKey)
    else acctLines.push(t.accountSignedIn)
    if (planText) acctLines.push(t.planLabel + planText)
  }
  if (canSelect) {
    acctLines.push(isVi ? `Bấm để chuyển sang dùng tài khoản ${displayTag}` : `Click to switch active account to ${displayTag}`)
  }
  const logoTip = acctLines.join('\n')
  const isSlotActive = slot.isActive && !slot.locked

  const timeStr = slotLimits.at ? hhmm(slotLimits.at) : ''
  const planMeta = slotLimits.plan ? cap(slotLimits.plan) : ''

  const isThisAuth = data.authBusy !== 'idle' && (data.authAccountId || 'default') === slot.id
  const isThisReset = Boolean(data.resetBusy && (data.resetAccountId || 'default') === slot.id)
  const loginPending = isPending(`codexLogin:${slot.id}`) || (isThisAuth && data.authBusy === 'login')
  const logoutPending = isPending(`codexLogout:${slot.id}`) || (isThisAuth && data.authBusy === 'logout')
  const lockPending = isPending(`toggleCodexAccountLock:${slot.id}`)
  const removePending = isPending(`removeCodexAccount:${slot.id}`)
  const selectPending = isPending(`selectCodexAccount:${slot.id}`)
  const compactPending = isPending(`setCompact:codex:${slot.id}`)
  const cancelLoginPending = isPending('cancelLogin')

  const resetInfo = slotLimits.resetCredits
  const resetCount = resetInfo && typeof resetInfo.availableCount === 'number' ? resetInfo.availableCount : 0
  const hasReset = resetCount > 0
  const resetTip = hasReset
    ? `${t.resetCountAvailPrefix}${resetCount}${t.resetCountAvailSuffix}`
    : t.resetCountZeroTip

  const rmTip = isVi ? `Xoá hồ sơ ${displayTag}` : `Remove ${displayTag}`
  const lockTip = slot.locked
    ? isVi
      ? `Đang khoá ${displayTag} (plugin không dùng) — bấm để mở khoá`
      : `${displayTag} is locked (skipped by plugin) — click to unlock`
    : isVi
      ? `Khoá ${displayTag} (tạm không cho plugin dùng)`
      : `Lock ${displayTag} (prevent plugin from using this account)`

  const actionBusy = loginPending || logoutPending || lockPending || removePending
  const showActions = actionsOpen || actionBusy
  const moreActionsTip = showActions
    ? (isVi ? 'Thu gọn' : 'Collapse')
    : (isVi ? 'Mở rộng' : 'More actions')

  useEffect(() => {
    if (!actionsOpen) return
    function onDocMouseDown(e: MouseEvent) {
      if (actionsWrapRef.current && e.target instanceof Node && !actionsWrapRef.current.contains(e.target)) {
        setActionsOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocMouseDown)
    return () => document.removeEventListener('mousedown', onDocMouseDown)
  }, [actionsOpen])

  return (
    <div class="section">
      <div class="section-title">
        <span class="title-left">
          <span
            class={`quota-label${slotQuotaCls}${canSelect ? ' clickable' : ''}`}
            data-tip={slotQuotaTip}
            onClick={canSelect && !selectPending ? () => onPost({ type: 'selectCodexAccount', accountId: slot.id }) : undefined}
          >
            {displayTitle}
          </span>
          {selectPending && <SpinnerIcon />}
          {' '}
          <span
            class={`brand-logo codex-logo-svg${isSlotActive ? ' is-active' : ''}${canSelect ? ' clickable' : ''}`}
            data-tip={logoTip}
            role={canSelect ? 'button' : undefined}
            tabIndex={canSelect ? 0 : undefined}
            aria-label={logoTip}
            onClick={canSelect && !selectPending ? () => onPost({ type: 'selectCodexAccount', accountId: slot.id }) : undefined}
            onKeyDown={
              canSelect && !selectPending
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onPost({ type: 'selectCodexAccount', accountId: slot.id })
                    }
                  }
                : undefined
            }
          >
            <CodexLogoIcon />
          </span>{' '}
          {slot.status === 'ok' && (
            isThisReset ? (
              <button type="button" class="mini-btn reset-count-btn is-pending" disabled data-tip={t.resetBusy}>
                <SpinnerIcon />
              </button>
            ) : (
              <button
                type="button"
                class={`mini-btn reset-count-btn${hasReset ? ' has-credit' : ''}`}
                disabled={!hasReset}
                data-tip={resetTip}
                onClick={() => {
                  if (!data.resetBusy && hasReset) onRequestReset(slot.id)
                }}
              >
                {resetCount}
              </button>
            )
          )}
        </span>
        <span class="title-right">
          {(planMeta || timeStr) && (
            <span class="title-meta" data-tip={timeStr ? `${t.updatedAtTip}${timeStr}` : undefined}>
              {planMeta}
              {planMeta && timeStr ? ' · ' : ''}
              {timeStr && (
                <>
                  <ClockIcon />
                  {timeStr}
                </>
              )}
            </span>
          )}
          <span class="acct-actions-wrap" ref={actionsWrapRef}>
            <span class={`acct-actions-tray${showActions ? ' open' : ''}`} aria-hidden={!showActions}>
              <button
                type="button"
                class={`lock-btn${slot.locked ? ' locked' : ''}${lockPending ? ' is-pending' : ''}`}
                disabled={lockPending}
                tabIndex={showActions ? 0 : -1}
                data-tip={lockTip}
                aria-label={lockTip}
                onClick={() => onPost({ type: 'toggleCodexAccountLock', accountId: slot.id })}
              >
                {lockPending ? <SpinnerIcon /> : slot.locked ? <LockClosedIcon /> : <LockOpenIcon />}
              </button>
              {!slot.isDefault && (
                <button
                  type="button"
                  class={`remove-acct-btn${removePending ? ' is-pending' : ''}`}
                  disabled={data.authBusy !== 'idle' || removePending}
                  tabIndex={showActions ? 0 : -1}
                  data-tip={rmTip}
                  aria-label={rmTip}
                  onClick={() => onPost({ type: 'removeCodexAccount', accountId: slot.id })}
                >
                  {removePending ? <SpinnerIcon /> : '×'}
                </button>
              )}
              {slot.status !== 'missing' && (
                loginPending ? (
                  <button type="button" class="mini-btn mini-icon is-pending" disabled tabIndex={showActions ? 0 : -1} data-tip={t.authSigningIn}>
                    <SpinnerIcon />
                  </button>
                ) : logoutPending ? (
                  <button type="button" class="mini-btn mini-icon danger is-pending" disabled tabIndex={showActions ? 0 : -1} data-tip={t.authSigningOut}>
                    <SpinnerIcon />
                  </button>
                ) : slot.status === 'ok' ? (
                  <button
                    type="button"
                    class="mini-btn mini-icon danger"
                    tabIndex={showActions ? 0 : -1}
                    data-tip={t.logoutTip}
                    aria-label={t.logoutTip}
                    onClick={() => onPost({ type: 'codexLogout', accountId: slot.id })}
                  >
                    <LogoutIcon />
                  </button>
                ) : (
                  <button
                    type="button"
                    class="mini-btn mini-icon"
                    tabIndex={showActions ? 0 : -1}
                    data-tip={t.loginTip}
                    aria-label={t.loginTip}
                    onClick={() => onPost({ type: 'codexLogin', accountId: slot.id })}
                  >
                    <LoginIcon />
                  </button>
                )
              )}
            </span>
            <button
              type="button"
              class={`acct-more-btn${showActions ? ' open' : ''}${slot.locked && !showActions ? ' is-locked' : ''}`}
              data-tip={moreActionsTip}
              aria-label={moreActionsTip}
              aria-expanded={showActions}
              onClick={() => setActionsOpen((v) => !v)}
            >
              <PlusIcon />
            </button>
          </span>
          <button
            type="button"
            class={`collapse-btn${compactPending ? ' is-pending' : ''}`}
            disabled={compactPending}
            data-tip={isCompact ? t.expandTip : t.compactTip}
            onClick={() => onPost({ type: 'setCompact', card: 'codex', accountId: slot.id, compact: !isCompact })}
          >
            {compactPending ? <SpinnerIcon /> : isCompact ? '▾' : '▴'}
          </button>
        </span>
      </div>

      {isThisAuth && data.authBusy === 'login' && (
        <div class="auth-box">
          <div>{t.authWaiting} ({slot.label})</div>
          <div class="auth-actions">
            {data.loginUrl ? (
              <>
                <button type="button" class="btn" onClick={() => onPost({ type: 'copyLoginUrl' })}>
                  {t.copyLink}
                </button>
                <button type="button" class="btn" onClick={() => onPost({ type: 'openLoginUrl' })}>
                  {t.openBrowser}
                </button>
              </>
            ) : (
              <span class="muted">{t.fetchingLink}</span>
            )}
            <button
              type="button"
              class={`btn${cancelLoginPending ? ' is-pending' : ''}`}
              disabled={cancelLoginPending}
              onClick={() => onPost({ type: 'cancelLogin' })}
            >
              {cancelLoginPending ? <SpinnerIcon /> : t.cancel}
            </button>
          </div>
        </div>
      )}

      {slotWins.length === 0 ? (
        <div class="muted">{slot.status === 'login' ? t.accountNotSignedIn : t.codexNoData}</div>
      ) : isCompact ? (
        <div class="short-row">
          <div class="short-items">
            {slotWins.map((w, idx) => {
              const pct = codexLeftPct(w, now)
              const wName = winName(w.minutes, t)
              const tip = `${wName}: ${leftText(pct, t)} · ${resetLabel(w.resetsAt, now, t)}`
              return (
                <span key={`${w.minutes}-${idx}`} class="short-chip" data-tip={tip}>
                  <span class="short-label">{shortWinLabel(wName, t)}</span>
                  <span class="short-track">
                    <div class={`bar-fill ${barClass(pct)}`} style={{ width: `${pct}%` }} />
                  </span>
                  <span class="short-pct">{pct}%</span>
                </span>
              )
            })}
          </div>
        </div>
      ) : (
        slotWins.map((w, idx) => {
          const pct = codexLeftPct(w, now)
          return (
            <div key={`${w.minutes}-${idx}`} class="bar-group">
              <div class="bar-head">
                <span>{winName(w.minutes, t)}</span>
                <span>{leftText(pct, t)}</span>
              </div>
              <div class="bar-track">
                <div class={`bar-fill ${barClass(pct)}`} style={{ width: `${pct}%` }} />
              </div>
              <div class="bar-meta">
                <span>{resetLabel(w.resetsAt, now, t)}</span>
              </div>
            </div>
          )
        })
      )}
    </div>
  )
}
