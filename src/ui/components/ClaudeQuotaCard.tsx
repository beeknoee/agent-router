import { useEffect, useRef, useState } from 'preact/hooks'
import type { ClaudeAccountSlot } from '../../claude-cli'
import { AccountHealthAlert, MinimalQuotaRing, accountHealthDisplay } from './CodexQuotaCard'
import { CliInstallButton } from './InstallGuideModal'
import { ClaudeLogo, ClockIcon, LockClosedIcon, LockOpenIcon, LoginIcon, LogoutIcon, PlusIcon, SettingsIcon, SpinnerIcon } from '../icons'
import type { PostMessageFn, WebviewStrings } from '../types'
import { barClass, cap, codexLeftPct, fmtSubDateTime, hhmm, leftText, resetLabel, shortWinLabel, subExpirySeverity, winName } from '../utils'

interface ClaudeQuotaCardProps {
  slot: ClaudeAccountSlot
  slotIdx: number
  hasMulti: boolean
  npmAvailable: boolean
  installingClaude: boolean
  t: WebviewStrings
  isVi: boolean
  now: number
  isCompact: boolean
  minimalMode?: boolean
  warnThreshold: number
  isPending: (key: string) => boolean
  onOpenSettings: () => void
  onOpenInstallGuide: () => void
  onPost: PostMessageFn
}

export function ClaudeQuotaCard({
  slot, slotIdx, hasMulti, t, isVi, now, isCompact, minimalMode, warnThreshold, isPending, onOpenSettings, onOpenInstallGuide, onPost,
  npmAvailable, installingClaude,
}: ClaudeQuotaCardProps) {
  const [actionsOpen, setActionsOpen] = useState(false)
  const actionsRef = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!actionsOpen) return
    function closeOutside(event: MouseEvent) {
      if (event.target instanceof Node && !actionsRef.current?.contains(event.target)) setActionsOpen(false)
    }
    document.addEventListener('mousedown', closeOutside)
    return () => document.removeEventListener('mousedown', closeOutside)
  }, [actionsOpen])

  const { status, account, limits } = slot
  const active = slot.isActive && !slot.locked
  const canSelect = hasMulti && !slot.isActive && !slot.locked && status === 'ok'
  const first = slotIdx === 0
  const title = hasMulti ? `${slotIdx + 1}. Claude` : 'Claude'
  const accountLabel = account?.email || slot.label
  const selectTip = isVi ? `Chuyển sang tài khoản ${accountLabel}` : `Switch to ${accountLabel}`
  const selectPending = isPending(`selectClaudeAccount:${slot.id}`)
  const AccountControl = canSelect ? 'button' : 'span'
  const selectProps = canSelect ? {
    type: 'button' as const, disabled: selectPending, 'aria-label': selectTip,
    onClick: () => onPost({ type: 'selectClaudeAccount', accountId: slot.id }),
  } : {}
  const windows = [limits?.p, limits?.s].flatMap(w => {
    if (!w) return []
    const pct = codexLeftPct({ ...w, minutes: w.mins }, now)
    return [{ name: winName(w.mins, t), pct, left: leftText(pct, t), reset: resetLabel(w.resetsAt, now, t) }]
  })
  const minPct = Math.min(...windows.map(w => w.pct))
  let quotaClass = active ? ' is-active' : ''
  if (!active && minPct <= warnThreshold) quotaClass = minPct <= 10 ? ' crit-blink' : ' warn-blink'

  const plan = cap(account?.plan || '')
  const time = limits?.at ? hhmm(limits.at) : ''
  const updatedTip = time ? `\n${t.updatedAtTip}${time}` : ''
  const accountTip = [
    t.tabClaudeCli,
    account?.email && t.accountLabel + account.email,
    status === 'login' ? t.accountNotSignedIn : (plan && t.planLabel + plan),
  ].filter(Boolean).join('\n')
  const expires = fmtSubDateTime(account?.subscriptionUntil)
  // Estimated renewals recur monthly, so they are never an expiry warning.
  const severity = (expires && !account?.subscriptionEstimated) ? subExpirySeverity(account?.subscriptionUntil) : null
  const health = accountHealthDisplay(slot.healthError, t)
  const compact = minimalMode || isCompact
  const logoTip = [
    accountTip, canSelect && selectTip,
    expires && `${t.subscriptionExpiresLabel}${account?.subscriptionEstimated ? '~' : ''}${expires}`,
    health?.text,
  ].filter(Boolean).join('\n')
  const logoProps = {
    class: `brand-logo claude-logo-svg${canSelect ? ' clickable' : ''}${health ? ' ' + health.className : severity ? ' sub-exp-' + severity : ''}`,
    'data-tip': logoTip,
    'data-tip-last-tone': health?.tone ?? severity,
    'aria-label': logoTip,
  }
  const authType = status === 'ok' ? 'claudeLogout' : 'claudeLogin'
  const authTip = (status === 'ok' ? t.logoutTip : t.loginTip).replace('Codex', 'Claude')
  const authPending = isPending(`claudeLogin:${slot.id}`) || isPending(`claudeLogout:${slot.id}`)
  const lockPending = isPending(`toggleClaudeAccountLock:${slot.id}`)
  const removePending = isPending(`removeClaudeAccount:${slot.id}`)
  const lockTip = slot.locked ? (isVi ? 'Mở khoá' : 'Unlock') : (isVi ? 'Khoá' : 'Lock')
  const removeTip = isVi ? `Xoá tài khoản ${accountLabel}` : `Remove account ${accountLabel}`
  const hidePending = first && isPending('setClaudeShowCard')
  const compactPending = isPending(`setCompact:claude:${slot.id}`)
  const compactTip = isCompact ? t.expandTip : t.compactTip
  const showActions = actionsOpen || authPending || removePending || hidePending
  const actionTabIndex = showActions ? 0 : -1
  const moreTip = showActions ? (isVi ? 'Thu gọn' : 'Collapse') : (isVi ? 'Mở rộng' : 'More actions')

  return (
    <div class={`section claude-card${minimalMode ? ' is-minimal' : ''}`}>
      <div class={minimalMode ? 'section-title minimal-quota-row' : 'section-title'}
        style={minimalMode ? { flexWrap: 'nowrap' } : undefined}>
        <span class="title-left">
          {(!minimalMode || hasMulti) && (
            <AccountControl class={'quota-label' + quotaClass + (canSelect ? ' clickable' : '')}
              data-tip={canSelect ? selectTip : accountTip} {...selectProps}>
              {minimalMode ? `${slotIdx + 1}.` : title}
            </AccountControl>
          )}
          {canSelect ? (
            <button {...selectProps} {...logoProps}>
              <ClaudeLogo />
            </button>
          ) : (
            <span {...logoProps} role="img">
              <ClaudeLogo />
            </span>
          )}
          {compact && health?.badge}
        </span>
        <span class="title-right">
          {!minimalMode && time && (
            <span class="title-meta" data-tip={time ? t.updatedAtTip + time : undefined}>
              <ClockIcon />
            </span>
          )}
          {status === 'ok' && (
            <button type="button" class={'lock-btn' + (slot.locked ? ' locked' : '')
              + (minimalMode && !slot.locked && !lockPending ? ' hover-reveal-btn' : '')}
              disabled={lockPending} data-tip={lockTip} aria-label={lockTip} aria-pressed={slot.locked}
              onClick={() => onPost({ type: 'toggleClaudeAccountLock', accountId: slot.id })}>
              {lockPending ? <SpinnerIcon /> : slot.locked ? <LockClosedIcon /> : <LockOpenIcon />}
            </button>
          )}
          {minimalMode ? (
            <>
              {status !== 'missing' && (
                <button type="button" class={'mini-btn mini-icon' + (status === 'ok' ? ' danger hover-reveal-btn' : '')
                  + (authPending ? ' is-pending' : '')}
                  data-tip={authTip} aria-label={authTip} disabled={authPending}
                  onClick={() => onPost({ type: authType, accountId: slot.id })}>
                  {authPending ? <SpinnerIcon /> : status === 'ok' ? <LogoutIcon /> : <LoginIcon />}
                </button>
              )}
              {!slot.isDefault && (
                <button type="button" class={'remove-acct-btn hover-reveal-btn' + (removePending ? ' is-pending' : '')} disabled={removePending}
                  data-tip={removeTip} aria-label={removeTip}
                  onClick={() => onPost({ type: 'removeClaudeAccount', accountId: slot.id })}>
                  {removePending ? <SpinnerIcon /> : '×'}
                </button>
              )}
            </>
          ) : (
            <span class="acct-actions-wrap" ref={actionsRef}>
              <span class={'acct-actions-tray' + (showActions ? ' open' : '')} aria-hidden={!showActions}>
                {status !== 'missing' && (
                  <button type="button" class={'mini-btn mini-icon' + (status === 'ok' ? ' danger' : '')}
                    tabIndex={actionTabIndex} data-tip={authTip} aria-label={authTip} disabled={authPending}
                    onClick={() => onPost({ type: authType, accountId: slot.id })}>
                    {authPending ? <SpinnerIcon /> : status === 'ok' ? <LogoutIcon /> : <LoginIcon />}
                  </button>
                )}
                {!slot.isDefault && (
                  <button type="button" class="remove-acct-btn" tabIndex={actionTabIndex} disabled={removePending}
                    data-tip={removeTip} aria-label={removeTip}
                    onClick={() => onPost({ type: 'removeClaudeAccount', accountId: slot.id })}>
                    {removePending ? <SpinnerIcon /> : '×'}
                  </button>
                )}
                {first && <button type="button" class="mini-btn mini-icon" tabIndex={actionTabIndex}
                  data-tip={t.settingsTitle} aria-label={t.settingsTitle}
                  onClick={() => { setActionsOpen(false); onOpenSettings() }}>
                  <SettingsIcon />
                </button>}
                {first && <button type="button" class="remove-acct-btn" tabIndex={actionTabIndex} disabled={hidePending}
                  data-tip={t.hideClaudeCardTip} aria-label={t.hideClaudeCardTip}
                  onClick={() => onPost({ type: 'setClaudeShowCard', show: false })}>
                  {hidePending ? <SpinnerIcon /> : '×'}
                </button>}
              </span>
              <button type="button" class={'acct-more-btn' + (showActions ? ' open' : '')}
                data-tip={moreTip} aria-label={moreTip} aria-expanded={showActions}
                onClick={() => setActionsOpen(open => !open)}>
                <PlusIcon />
              </button>
            </span>
          )}
          {!minimalMode && (
            <button type="button" class="collapse-btn" disabled={compactPending} data-tip={compactTip} aria-label={compactTip}
              onClick={() => onPost({ type: 'setCompact', card: 'claude', accountId: slot.id, compact: !isCompact })}>
              {compactPending ? <SpinnerIcon /> : isCompact ? '▾' : '▴'}
            </button>
          )}
        </span>
      </div>

      {!compact && health && (
        <AccountHealthAlert health={health} disabled={authPending}
          onLogin={() => onPost({ type: 'claudeLogin', accountId: slot.id })} />
      )}

      {minimalMode && status !== 'login' && status !== 'missing' && windows.length > 0 && (
        <div class="minimal-rings">
          {windows.map(w => (
            <MinimalQuotaRing key={w.name} pct={w.pct} label={shortWinLabel(w.name, t)}
              tip={`${w.name}: ${w.left} · ${w.reset}${updatedTip}`} />
          ))}
        </div>
      )}

      {status === 'missing' ? (
        <div class="alert err alert-action-row">
          <span>{t.claudeNotInstalled}</span>
          <div class="alert-actions">
            <CliInstallButton tool="claude" t={t} onPost={onPost} npmAvailable={npmAvailable} installing={installingClaude} />
            <button type="button" class="btn alert-guide-btn" onClick={onOpenInstallGuide}>{t.installGuideBtn}</button>
          </div>
        </div>
      ) : status === 'login' ? (
        <div class="alert">
          {t.claudeNotSignedIn}{' '}
          <button type="button" class="btn" disabled={authPending} onClick={() => onPost({ type: 'claudeLogin', accountId: slot.id })}>
            {authPending ? <SpinnerIcon /> : isVi ? 'Đăng nhập' : 'Login'}
          </button>
        </div>
      ) : windows.length === 0 ? (
        <div class="muted">
          {status === 'ok' && [t.claudeReadyHint, account?.email, plan].filter(Boolean).join(' · ') + ' · '}
          <small>{t.claudeQuotaNoData}</small>
        </div>
      ) : minimalMode ? null : isCompact ? (
        <div class="short-row">
          <div class="short-items">
            {windows.map(w => (
              <span key={w.name} class="short-chip" data-tip={w.name + ': ' + w.left + ' · ' + w.reset}>
                <span class="short-label">{shortWinLabel(w.name, t)}</span>
                <span class="short-track">
                  <div class={'bar-fill ' + barClass(w.pct)} style={{ width: w.pct + '%' }} />
                </span>
                <span class="short-pct">{w.pct}%</span>
              </span>
            ))}
          </div>
        </div>
      ) : windows.map(w => (
        <div key={w.name} class="bar-group">
          <div class="bar-head"><span>{w.name}</span><span>{w.left}</span></div>
          <div class="bar-track">
            <div class={'bar-fill ' + barClass(w.pct)} style={{ width: w.pct + '%' }} />
          </div>
          <div class="bar-meta"><span>{w.reset}</span></div>
        </div>
      ))}
    </div>
  )
}
