import { useCallback, useEffect, useRef, useState } from 'preact/hooks'
import type { ClaudeAccountSlot, ClaudeCliPublicState } from '../claude-cli'
import { AgyQuotaCard } from './components/AgyQuotaCard'
import { BeePlatformCard } from './components/BeePlatformCard'
import { ClaudeQuotaCard } from './components/ClaudeQuotaCard'
import { CodexQuotaCard } from './components/CodexQuotaCard'
import { Header } from './components/Header'
import { InstallGuideModal } from './components/InstallGuideModal'
import { ResetModal } from './components/ResetModal'
import { RunningCard } from './components/RunningCard'
import { SessionCard } from './components/SessionCard'
import { SettingsModal, type SettingsTab } from './components/SettingsModal'
import { SkillsModal } from './components/SkillsModal'
import { SwitchGrid } from './components/SwitchGrid'
import { TokenTable } from './components/TokenTable'
import { TooltipLayer } from './components/TooltipLayer'
import type { BeeApiPublicState, CodexAccountSlot, I18nBundle, Lang, PanelData, PostMessageFn } from './types'

interface AppProps {
  data: PanelData | null
  i18n: I18nBundle
  codexLogo: string
  agyLogo: string
  onPost: PostMessageFn
}

const INSTANT_ACTIONS = new Set(['copyLoginUrl', 'openLoginUrl', 'openExternalUrl', 'refresh'])

function actionKeyFor(msg: Record<string, unknown>): string {
  const type = String(msg.type || '')
  if (type === 'setCompact') {
    const card = String(msg.card || '')
    const aid = typeof msg.accountId === 'string' && msg.accountId ? `:${msg.accountId}` : ''
    return `setCompact:${card}${aid}`
  }
  if (type === 'setScope') {
    return `setScope:${String(msg.scope || '')}`
  }
  if (typeof msg.runId === 'string' && msg.runId) {
    return `${type}:${msg.runId}`
  }
  if (typeof msg.addonId === 'string' && msg.addonId) {
    return `${type}:${msg.addonId}`
  }
  if (typeof msg.modelId === 'string' && msg.modelId) {
    return `${type}:${msg.modelId}`
  }
  if (typeof msg.accountId === 'string' && msg.accountId) {
    return `${type}:${msg.accountId}`
  }
  return type
}

export function App({ data, i18n, codexLogo, agyLogo, onPost }: AppProps) {
  const [resetConfirmAccountId, setResetConfirmAccountId] = useState('')
  const [optimisticResetAccountId, setOptimisticResetAccountId] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general')
  const [installGuideTab, setInstallGuideTab] = useState<'codex' | 'claude' | null>(null)
  const [skillsOpen, setSkillsOpen] = useState(false)
  const [pendingKey, setPendingKey] = useState('')
  const pendingTimerRef = useRef<number | null>(null)

  const rawLang = data?.lang
  const lang: Lang = rawLang === 'vi' || rawLang === 'zh' || rawLang === 'es' || rawLang === 'fr' ? rawLang : 'en'

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  useEffect(() => {
    setOptimisticResetAccountId('')
    setPendingKey('')
    if (pendingTimerRef.current !== null) {
      window.clearTimeout(pendingTimerRef.current)
      pendingTimerRef.current = null
    }
  }, [data])

  useEffect(() => {
    return () => {
      if (pendingTimerRef.current !== null) {
        window.clearTimeout(pendingTimerRef.current)
      }
    }
  }, [])

  const handlePost = useCallback<PostMessageFn>(
    (msg) => {
      const type = String(msg.type || '')
      if (!INSTANT_ACTIONS.has(type)) {
        const key = actionKeyFor(msg)
        setPendingKey(key)
        if (pendingTimerRef.current !== null) {
          window.clearTimeout(pendingTimerRef.current)
        }
        const timeoutMs = type === 'toggleAddon' || type === 'uninstallAddon' ? 95000 : 12000
        pendingTimerRef.current = window.setTimeout(() => {
          setPendingKey('')
          pendingTimerRef.current = null
        }, timeoutMs)
      }
      onPost(msg)
    },
    [onPost],
  )

  const isPending = useCallback((key: string) => pendingKey === key, [pendingKey])

  if (!data) {
    return <div class="muted">Loading Agent Router...</div>
  }

  const effectiveData: PanelData = optimisticResetAccountId
    ? { ...data, resetBusy: true, resetAccountId: optimisticResetAccountId }
    : data

  const t = i18n[lang]
  const isVi = lang === 'vi'
  const now = Date.now()

  const rawAccounts: CodexAccountSlot[] =
    Array.isArray(effectiveData.codexAccounts) && effectiveData.codexAccounts.length > 0
      ? effectiveData.codexAccounts
      : [
          {
            id: 'default',
            label: '#1',
            codexHome: '',
            isDefault: true,
            isActive: true,
            locked: false,
            status: effectiveData.codexStatus,
            account: effectiveData.codexAccount || {},
            limits: effectiveData.codexLimits || { at: 0, plan: '' },
          },
        ]

  const hasMulti = rawAccounts.length > 1
  const codexCompactMap =
    effectiveData.codexCompactMap && typeof effectiveData.codexCompactMap === 'object'
      ? effectiveData.codexCompactMap
      : {}
  const codexWarnThreshold = Math.max(20, Number(effectiveData.reservePercent) || 20)

  const resetTargetSlot = resetConfirmAccountId
    ? rawAccounts.find((s) => s.id === resetConfirmAccountId) ?? null
    : null
  const resetAvailCount =
    resetTargetSlot &&
    resetTargetSlot.limits?.resetCredits &&
    typeof resetTargetSlot.limits.resetCredits.availableCount === 'number'
      ? resetTargetSlot.limits.resetCredits.availableCount
      : 0

  const beeState: BeeApiPublicState = effectiveData.beeApi ?? {
    mode: 'off',
    baseUrl: 'https://platform.beeknoee.com/api/v1',
    hasApiKey: false,
    maskedKey: '',
    models: [],
    activeModel: '',
    showCard: true,
  }

  const claudeState: ClaudeCliPublicState = effectiveData.claudeCli ?? {
    mode: 'off',
    status: 'unknown',
    showCard: true,
    routing: {
      read: {
        easy: { model: 'haiku', effort: 'low' },
        medium: { model: 'claude-sonnet-5', effort: 'medium' },
        hard: { model: 'claude-opus-5', effort: 'high' },
      },
      write: {
        easy: { model: 'claude-sonnet-5', effort: 'high' },
        medium: { model: 'claude-sonnet-5', effort: 'high' },
        hard: { model: 'claude-opus-5', effort: 'high' },
      },
    },
  }

  const claudeAccounts: ClaudeAccountSlot[] = Array.isArray(claudeState.accounts) && claudeState.accounts.length
    ? claudeState.accounts
    : [{
        id: 'default', label: '#1', configDir: '', isDefault: true, isActive: true, locked: false,
        status: claudeState.status, account: claudeState.account, limits: claudeState.limits,
      }]

  function openSettings(tab: SettingsTab) {
    setSettingsTab(tab)
    setSettingsOpen(true)
  }

  const quotaCards = (
    <>
      {rawAccounts.map((slot, slotIdx) => {
        const slotCompact = Object.prototype.hasOwnProperty.call(codexCompactMap, slot.id)
          ? Boolean(codexCompactMap[slot.id])
          : Boolean(effectiveData.codexCompact)
        return (
          <CodexQuotaCard
            key={slot.id}
            slot={slot}
            slotIdx={slotIdx}
            hasMulti={hasMulti}
            data={effectiveData}
            t={t}
            isVi={isVi}
            codexLogo={codexLogo}
            now={now}
            isCompact={slotCompact}
            minimalMode={Boolean(effectiveData.minimalMode)}
            warnThreshold={codexWarnThreshold}
            isPending={isPending}
            onPost={handlePost}
            onRequestReset={(accountId) => setResetConfirmAccountId(accountId)}
          />
        )
      })}

      {claudeState.showCard !== false && claudeAccounts.map((slot, slotIdx) => (
        <ClaudeQuotaCard
          key={slot.id}
          slot={slot}
          slotIdx={slotIdx}
          hasMulti={claudeAccounts.length > 1}
          t={t}
          isVi={isVi}
          now={now}
          isCompact={Boolean(effectiveData.claudeCompact)}
          minimalMode={Boolean(effectiveData.minimalMode)}
          warnThreshold={codexWarnThreshold}
          isPending={isPending}
          onOpenSettings={() => openSettings('claude')}
          onOpenInstallGuide={() => setInstallGuideTab('claude')}
          onPost={handlePost}
        />
      ))}
    </>
  )

  return (
    <>
      <TooltipLayer />
      <Header
        data={effectiveData}
        t={t}
        onOpenSkills={() => setSkillsOpen(true)}
        onPost={handlePost}
      />
      {effectiveData.notice && <div class="notice">{effectiveData.notice}</div>}
      <SessionCard data={effectiveData} t={t} isPending={isPending} onPost={handlePost} />
      <SwitchGrid data={effectiveData} t={t} isVi={isVi} isPending={isPending} onPost={handlePost}
        codexAccountCount={rawAccounts.length} claudeAccountCount={claudeAccounts.length}
        onOpenSettings={() => openSettings('general')}
        onOpenInstallGuide={() => setInstallGuideTab('codex')} />

      {effectiveData.minimalMode ? <div class="minimal-quota-grid">{quotaCards}</div> : quotaCards}

      <AgyQuotaCard
        data={effectiveData}
        t={t}
        agyLogo={agyLogo}
        now={now}
        isCompact={Boolean(effectiveData.agyCompact)}
        minimalMode={Boolean(effectiveData.minimalMode)}
        isPending={isPending}
        onPost={handlePost}
      />

      {beeState.showCard !== false && (
        <BeePlatformCard
          bee={beeState}
          t={t}
          isVi={isVi}
          isPending={isPending}
          onOpenSettings={() => openSettings('bee')}
          onPost={handlePost}
        />
      )}

      <TokenTable
        data={effectiveData}
        t={t}
        isVi={isVi}
        minimalMode={Boolean(effectiveData.minimalMode)}
        isPending={isPending}
        onPost={handlePost}
      />

      <RunningCard
        running={Array.isArray(effectiveData.running) ? effectiveData.running : []}
        sessions={Array.isArray(effectiveData.sessions) ? effectiveData.sessions : []}
        codexAccounts={rawAccounts}
        t={t}
        isPending={isPending}
        onPost={handlePost}
      />

      {skillsOpen && (
        <SkillsModal
          addons={Array.isArray(effectiveData.addons) ? effectiveData.addons : []}
          t={t}
          isPending={isPending}
          onClose={() => setSkillsOpen(false)}
          onPost={handlePost}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          initialTab={settingsTab}
          codexRouting={effectiveData.codexRouting}
          codexModels={effectiveData.codexModels}
          codexRoutingPending={isPending('saveCodexRouting') || isPending('resetCodexRouting')}
          beeRoutingPending={isPending('saveBeeRouting') || isPending('resetBeeRouting')}
          bee={beeState}
          lang={lang}
          claude={claudeState}
          showClaudeCardPending={isPending('setClaudeShowCard')}
          claudeRoutingPending={isPending('saveClaudeRouting') || isPending('resetClaudeRouting')}
          t={t}
          reservePercent={effectiveData.reservePercent}
          testResult={effectiveData.beeTestResult}
          isVi={isVi}
          langPending={isPending('setLanguage')}
          reservePending={isPending('setReservePercent')}
          showCardPending={isPending('setBeeShowCard')}
          testing={isPending('testBeeApiSettings')}
          saving={isPending('saveBeeApiSettings')}
          clearing={isPending('clearBeeApiKey')}
          onClose={() => setSettingsOpen(false)}
          onPost={handlePost}
        />
      )}

      {installGuideTab !== null && (
        <InstallGuideModal initialTab={installGuideTab} t={t}
          onClose={() => setInstallGuideTab(null)} onPost={handlePost} />
      )}

      {resetTargetSlot && resetAvailCount > 0 && (
        <ResetModal
          slot={resetTargetSlot}
          availCount={resetAvailCount}
          t={t}
          onCancel={() => setResetConfirmAccountId('')}
          onConfirm={() => {
            const aid = resetTargetSlot.id || 'default'
            setResetConfirmAccountId('')
            setOptimisticResetAccountId(aid)
            handlePost({ type: 'codexResetQuota', accountId: aid })
          }}
        />
      )}
    </>
  )
}
