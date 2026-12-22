import { useEffect, useRef, useState } from 'preact/hooks'
import { ClockIcon, CodexLogoIcon, LockClosedIcon, LockOpenIcon, LoginIcon, LogoutIcon, PlusIcon, QuotaRing, SpinnerIcon } from '../icons'
import type { AccountHealthError, CodexAccountSlot, CodexWin, PanelData, PostMessageFn, WebviewStrings } from '../types'
import { barClass, cap, codexLeftPct, fmtDateTimeMs, fmtSubDateTime, hhmm, leftText, resetLabel, shortWinLabel, subExpirySeverity, winName } from '../utils'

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
  minimalMode?: boolean
  warnThreshold: number
  isPending: (key: string) => boolean
  onPost: PostMessageFn
  onRequestReset: (accountId: string) => void
}

export function accountHealthDisplay(issue: AccountHealthError | undefined, t: WebviewStrings) {
  if (!issue) return
  const headline = {
    auth: t.healthAuthExpired, expired: t.healthPlanExpired,
    quota: t.healthQuotaExhausted, error: t.healthCliError,
  }[issue.kind]
  const message = issue.message.trim()
  const text = message && message !== headline ? `${headline} · ${message}` : headline
  const warn = issue.kind === 'quota'
  const className = warn ? 'is-warn' : 'is-err'
  return {
    text, className, tone: warn ? 'warn' : 'crit',
    badge: <span class={`health-dot-badge ${className}`} data-tip={text} role="img" aria-label={text}>!</span>,
    relogin: issue.kind === 'auth' ? t.reloginBtn : undefined,
  }
}

export function AccountHealthAlert({ health, disabled, onLogin }: {
  health: NonNullable<ReturnType<typeof accountHealthDisplay>>
  disabled: boolean
  onLogin: () => void
}) {
  return (
    <div class={`account-health-alert ${health.className}`} data-tip={health.text}>
      <span>{health.text}</span>
      {health.relogin && (
        <button type="button" class="health-relogin-btn" disabled={disabled} onClick={onLogin}>
          {health.relogin}
        </button>
      )}
    </div>
  )
}

export function MinimalQuotaRing({ pct, label, tip }: { pct: number; label: string; tip: string }) {
  return (
    <span class="agy-ring-item agy-ring-chip" data-tip={tip} style={{ textTransform: 'none' }}>
      <QuotaRing pct={pct} tone={barClass(pct)} size={15} />
      <span class="agy-ring-meta">
        <span class="agy-ring-pct">{pct}%</span>
        <span class="agy-ring-lbl agy-ring-win">{label}</span>
      </span>
    </span>
  )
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
  minimalMode,
  warnThreshold,
  isPending,
  onPost,
  onRequestReset,
}: CodexQuotaCardProps) {
  const [actionsOpen, setActionsOpen] = useState(false)
  const actionsWrapRef = useRef<HTMLSpanElement>(null)

  const displayNum = slotIdx + 1
  const displayTitle = hasMulti ? `${displayNum}. Codex` : 'Codex'
  const displayTag = `#${displayNum}`
  const slotLimits = slot.limits || { at: 0, plan: '' }
  const slotWins = [slotLimits.p, slotLimits.s].filter((w): w is CodexWin => Boolean(w))
  const slotMinPct = slotWins.length > 0 ? Math.min(...slotWins.map((w) => codexLeftPct(w, now))) : null

  let slotQuotaCls = slot.isActive && !slot.locked ? ' is-active' : ''
  if (slotMinPct !== null && slotMinPct <= warnThreshold) {
    slotQuotaCls = slotMinPct <= 10 ? ' crit-blink' : ' warn-blink'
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
    if (acct.email) acctLines.push(t.accountLabel + acct.email)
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
  const expires = fmtSubDateTime(acct.subscriptionUntil)
  const severity = expires ? subExpirySeverity(acct.subscriptionUntil) : null
  const health = accountHealthDisplay(slot.healthError, t)
  const compact = minimalMode || isCompact
  if (expires) acctLines.push(t.subscriptionExpiresLabel + expires)
  if (health) acctLines.push(health.text)
  const logoTip = acctLines.join('\n')
  const isSlotActive = slot.isActive && !slot.locked

  const timeStr = slotLimits.at ? hhmm(slotLimits.at) : ''
  const updatedTip = timeStr ? `\n${t.updatedAtTip}${timeStr}` : ''

  const isThisAuth = data.authBusy !== 'idle' && (data.authAccountId || 'default') === slot.id
  const isLoggingIn = isThisAuth && data.authBusy === 'login'
  const isThisReset = Boolean(data.resetBusy && (data.resetAccountId || 'default') === slot.id)
  const loginPending = isPending(`codexLogin:${slot.id}`) || isLoggingIn
  const logoutPending = isPending(`codexLogout:${slot.id}`) || (isThisAuth && data.authBusy === 'logout')
  const lockPending = isPending(`toggleCodexAccountLock:${slot.id}`)
  const removePending = isPending(`removeCodexAccount:${slot.id}`)
  const selectPending = isPending(`selectCodexAccount:${slot.id}`)
  const compactPending = isPending(`setCompact:codex:${slot.id}`)
  const cancelLoginPending = isPending('cancelLogin')

  const resetInfo = slotLimits.resetCredits
  const resetCount = resetInfo && typeof resetInfo.availableCount === 'number' ? resetInfo.availableCount : 0
  const hasReset = resetCount > 0
  const resetExpiries = resetInfo?.expiresAtList?.length
    ? resetInfo.expiresAtList
    : (resetInfo?.nextExpiresAt ? [resetInfo.nextExpiresAt] : [])
  const resetExpiryLines = hasReset
    ? resetExpiries
        .map((ms, idx) => {
          const dt = fmtDateTimeMs(ms)
          if (!dt) return ''
          return isVi ? `• Lượt ${idx + 1}: hết hạn ${dt}` : `• #${idx + 1}: expires ${dt}`
        })
        .filter(Boolean)
    : []
  const resetTip = hasReset
    ? [`${t.resetCountAvailPrefix}${resetCount}${t.resetCountAvailSuffix}`, ...resetExpiryLines].join('\n')
    : t.resetCountZeroTip

  const rmTip = isVi ? `Xoá hồ sơ ${displayTag}` : `Remove ${displayTag}`
  const lockTip = slot.locked
    ? isVi
      ? `Đang khoá ${displayTag} (plugin không dùng) — bấm để mở khoá`
      : `${displayTag} is locked (skipped by plugin) — click to unlock`
    : isVi
      ? `Khoá ${displayTag} (tạm không cho plugin dùng)`
      : `Lock ${displayTag} (prevent plugin from using this account)`

  const actionBusy = loginPending || logoutPending || removePending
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

  const logo = (
    <span
      class={`brand-logo codex-logo-svg${isSlotActive ? ' is-active' : ''}${canSelect ? ' clickable' : ''}${health ? ' ' + health.className : severity ? ' sub-exp-' + severity : ''}`}
      data-tip={logoTip}
      data-tip-last-tone={health?.tone ?? severity}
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
    </span>
  )

  return (
    <div class={minimalMode ? `section is-minimal${isLoggingIn ? ' span-full' : ''}` : 'section'}>
      <div class={minimalMode ? 'section-title minimal-quota-row' : 'section-title'}>
        <span class="title-left">
          {(!minimalMode || hasMulti) && (
            <span
              class={`quota-label${slotQuotaCls}${canSelect ? ' clickable' : ''}`}
              data-tip={slotQuotaTip}
              onClick={canSelect && !selectPending ? () => onPost({ type: 'selectCodexAccount', accountId: slot.id }) : undefined}
            >
              {minimalMode ? `${displayNum}.` : displayTitle}
            </span>
          )}
          {selectPending && <SpinnerIcon />}
          {' '}
          {logo}{' '}
          {compact && health?.badge}
          {!minimalMode && slot.status === 'ok' && (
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
          {!minimalMode && timeStr && (
            <span class="title-meta" data-tip={timeStr ? `${t.updatedAtTip}${timeStr}` : undefined}>
              <ClockIcon />
            </span>
          )}
          {slot.status === 'ok' && (
            <button
              type="button"
              class={`lock-btn${minimalMode && !slot.locked && !lockPending ? ' hover-reveal-btn' : ''}${slot.locked ? ' locked' : ''}${lockPending ? ' is-pending' : ''}`}
              disabled={lockPending}
              data-tip={lockTip}
              aria-label={lockTip}
              aria-pressed={slot.locked}
              onClick={() => onPost({ type: 'toggleCodexAccountLock', accountId: slot.id })}
            >
              {lockPending ? <SpinnerIcon /> : slot.locked ? <LockClosedIcon /> : <LockOpenIcon />}
            </button>
          )}
          {minimalMode ? (
            <>
              {slot.status !== 'missing' && (
                loginPending ? (
                  <button type="button" class="mini-btn mini-icon is-pending" disabled data-tip={t.authSigningIn}>
                    <SpinnerIcon />
                  </button>
                ) : logoutPending ? (
                  <button type="button" class="mini-btn mini-icon danger hover-reveal-btn is-pending" disabled data-tip={t.authSigningOut}>
                    <SpinnerIcon />
                  </button>
                ) : slot.status === 'ok' ? (
                  <button
                    type="button"
                    class="mini-btn mini-icon danger hover-reveal-btn"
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
                    data-tip={t.loginTip}
                    aria-label={t.loginTip}
                    onClick={() => onPost({ type: 'codexLogin', accountId: slot.id })}
                  >
                    <LoginIcon />
                  </button>
                )
              )}
              {!slot.isDefault && (
                <button
                  type="button"
                  class={`remove-acct-btn hover-reveal-btn${removePending ? ' is-pending' : ''}`}
                  disabled={data.authBusy !== 'idle' || removePending}
                  data-tip={rmTip}
                  aria-label={rmTip}
                  onClick={() => onPost({ type: 'removeCodexAccount', accountId: slot.id })}
                >
                  {removePending ? <SpinnerIcon /> : '×'}
                </button>
              )}
            </>
          ) : (
            <span class="acct-actions-wrap" ref={actionsWrapRef}>
              <span class={`acct-actions-tray${showActions ? ' open' : ''}`} aria-hidden={!showActions}>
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
              </span>
              <button
                type="button"
                class={`acct-more-btn${showActions ? ' open' : ''}`}
                data-tip={moreActionsTip}
                aria-label={moreActionsTip}
                aria-expanded={showActions}
                onClick={() => setActionsOpen((v) => !v)}
              >
                <PlusIcon />
              </button>
            </span>
          )}
          {!minimalMode && (
            <button
              type="button"
              class={`collapse-btn${compactPending ? ' is-pending' : ''}`}
              disabled={compactPending}
              data-tip={isCompact ? t.expandTip : t.compactTip}
              onClick={() => onPost({ type: 'setCompact', card: 'codex', accountId: slot.id, compact: !isCompact })}
            >
              {compactPending ? <SpinnerIcon /> : isCompact ? '▾' : '▴'}
            </button>
          )}
        </span>
      </div>

      {!compact && health && (
        <AccountHealthAlert health={health} disabled={actionBusy || data.authBusy !== 'idle'}
          onLogin={() => onPost({ type: 'codexLogin', accountId: slot.id })} />
      )}

      {minimalMode && slot.status === 'ok' && slotWins.length > 0 && (
        <div class="minimal-rings">
          {isThisReset ? (
            <button type="button" class="mini-btn reset-count-btn minimal-reset-pill is-pending" disabled data-tip={t.resetBusy}>
              <SpinnerIcon />
            </button>
          ) : (
            <button
              type="button"
              class={`mini-btn reset-count-btn minimal-reset-pill${hasReset ? ' has-credit' : ''}`}
              disabled={!hasReset}
              data-tip={resetTip}
              aria-label={resetTip}
              onClick={() => {
                if (!data.resetBusy && hasReset) onRequestReset(slot.id)
              }}
            >
              {resetCount}
            </button>
          )}
          <span class="minimal-rings-sep" aria-hidden="true" />
          <div class="minimal-rings-pair">
            {slotWins.map((w, idx) => {
              const pct = codexLeftPct(w, now)
              const name = winName(w.minutes, t)
              const tip = `${name}: ${leftText(pct, t)} · ${resetLabel(w.resetsAt, now, t)}${updatedTip}`
              return <MinimalQuotaRing key={`${w.minutes}-${idx}`} pct={pct} label={shortWinLabel(name, t)} tip={tip} />
            })}
          </div>
        </div>
      )}

      {isLoggingIn && (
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

      {slot.status === 'login' && health?.relogin && !slotWins.length ? null : minimalMode && slot.status === 'missing' ? (
        <div class="muted">{t.accountMissing}</div>
      ) : slotWins.length === 0 || (minimalMode && slot.status !== 'ok') ? (
        <div class="muted">{slot.status === 'login' ? t.accountNotSignedIn : t.codexNoData}</div>
      ) : minimalMode ? null : isCompact ? (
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
