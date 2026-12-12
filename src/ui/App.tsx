import type { JSX } from 'preact'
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
const DEFAULT_CARD_ORDER = ['codex', 'claude', 'agy', 'bee', 'tokens', 'running'] as const
type CardSectionId = typeof DEFAULT_CARD_ORDER[number]
type DragItem = { kind: 'section' | 'codex-acct' | 'claude-acct'; id: string }
const INTERACTIVE = 'button, input, select, textarea, a, .clickable, .brand-logo, [role="button"], [role="dialog"]'

function normalizeCardOrder(saved: unknown): CardSectionId[] {
  const valid = Array.isArray(saved)
    ? saved.filter((id): id is CardSectionId => DEFAULT_CARD_ORDER.includes(id))
    : []
  return [...new Set([...valid, ...DEFAULT_CARD_ORDER])]
}

function reorderIds<T extends string>(ids: T[], fromId: string, toId: string): T[] {
  const from = ids.findIndex(id => id === fromId)
  const to = ids.findIndex(id => id === toId)
  if (from < 0 || to < 0 || from === to) return ids
  const next = [...ids]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

function orderedAccounts<T extends { id: string }>(accounts: T[], order: string[] | null): T[] {
  if (!order) return accounts
  const remaining = new Map(accounts.map(account => [account.id, account]))
  const sorted: T[] = []
  for (const id of order) {
    const account = remaining.get(id)
    if (account) {
      sorted.push(account)
      remaining.delete(id)
    }
  }
  return [...sorted, ...remaining.values()]
}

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
  if (typeof msg.tool === 'string' && msg.tool) return `${type}:${msg.tool}`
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
  const [cliInstalls, setCliInstalls] = useState<Partial<Record<'codex' | 'claude', number>>>({})
  const [optimisticCardOrder, setOptimisticCardOrder] = useState<CardSectionId[] | null>(null)
  const [optimisticCodexOrder, setOptimisticCodexOrder] = useState<string[] | null>(null)
  const [optimisticClaudeOrder, setOptimisticClaudeOrder] = useState<string[] | null>(null)
  const [dragSource, setDragSource] = useState<DragItem | null>(null)
  const [dragOver, setDragOver] = useState<DragItem | null>(null)
  const pressedControl = useRef(false)
  const pendingTimerRef = useRef<number | null>(null)

  const rawLang = data?.lang
  const lang: Lang = rawLang === 'vi' || rawLang === 'zh' || rawLang === 'es' || rawLang === 'fr' ? rawLang : 'en'

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  useEffect(() => {
    setOptimisticResetAccountId('')
    setOptimisticCardOrder(null)
    setOptimisticCodexOrder(null)
    setOptimisticClaudeOrder(null)
    setPendingKey('')
    if (pendingTimerRef.current !== null) {
      window.clearTimeout(pendingTimerRef.current)
      pendingTimerRef.current = null
    }
  }, [data])

  // Background snapshots also arrive during npm installs. Only release the
  // tool's button on an updated version, its result notice, or the timeout.
  const notice = data?.notice
  const previousNotice = useRef(notice)
  const updates = data?.updates
  useEffect(() => {
    const newNotice = notice !== previousNotice.current ? notice : undefined
    previousNotice.current = notice
    const timers: number[] = []
    for (const tool of ['codex', 'claude'] as const) {
      const deadline = cliInstalls[tool]
      if (!deadline) continue
      const finish = () => setCliInstalls(current =>
        current[tool] === deadline ? { ...current, [tool]: undefined } : current)
      const pkg = tool === 'codex' ? '@openai/codex' : '@anthropic-ai/claude-code'
      const info = updates?.[tool]
      if ((info?.installed && !info.hasUpdate) || newNotice?.startsWith(`Updated ${tool}`) ||
          newNotice?.includes(pkg) || newNotice?.startsWith('Node.js / npm is not installed')) {
        finish()
      } else {
        timers.push(window.setTimeout(finish, Math.max(0, deadline - Date.now())))
      }
    }
    return () => timers.forEach(timer => window.clearTimeout(timer))
  }, [cliInstalls, updates, notice])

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
      if (type === 'updateCliTool' && (msg.tool === 'codex' || msg.tool === 'claude')) {
        const tool = msg.tool
        setCliInstalls(current => ({ ...current, [tool]: Date.now() + 125000 }))
      } else if (!INSTANT_ACTIONS.has(type)) {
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

  const isPending = useCallback((key: string) => {
    if (key === 'updateCliTool:codex') return Boolean(cliInstalls.codex)
    if (key === 'updateCliTool:claude') return Boolean(cliInstalls.claude)
    return pendingKey === key
  }, [pendingKey, cliInstalls])

  if (!data) {
    return <div class="muted">Loading Agent Router...</div>
  }

  const effectiveData: PanelData = optimisticResetAccountId
    ? { ...data, resetBusy: true, resetAccountId: optimisticResetAccountId }
    : data

  const t = i18n[lang]
  const npmAvailable = effectiveData.updates?.npmAvailable !== false
  const installingCodex = isPending('updateCliTool:codex')
  const installingClaude = isPending('updateCliTool:claude')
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

  const minimalMode = Boolean(effectiveData.minimalMode)
  const cardOrder = optimisticCardOrder ?? normalizeCardOrder(effectiveData.cardOrder)
  const quotaSections = cardOrder.filter(id => id === 'codex' || id === 'claude')
  const [gridId, otherQuotaId] = quotaSections
  const codex = orderedAccounts(rawAccounts, optimisticCodexOrder)
  const claude = orderedAccounts(claudeAccounts, optimisticClaudeOrder)

  function moveItem(source: DragItem, targetId: string) {
    if (source.kind === 'section') {
      const moveGrid = minimalMode && (source.id === gridId || targetId === gridId)
      const ids = moveGrid ? cardOrder.filter(id => id !== otherQuotaId) : cardOrder
      const next = reorderIds(ids, source.id, targetId)
      if (next === ids) return
      if (moveGrid) next.splice(next.indexOf(gridId) + 1, 0, otherQuotaId)
      setOptimisticCardOrder(next)
      handlePost({ type: 'setCardOrder', order: next })
    } else {
      const isCodex = source.kind === 'codex-acct'
      const ids = (isCodex ? codex : claude).map(slot => slot.id)
      const next = reorderIds(ids, source.id, targetId)
      if (next === ids) return
      if (isCodex) {
        setOptimisticCodexOrder(next)
        handlePost({ type: 'reorderCodexAccounts', order: next })
      } else {
        setOptimisticClaudeOrder(next)
        handlePost({ type: 'reorderClaudeAccounts', order: next })
      }
    }
  }

  function dragProps(kind: DragItem['kind'], id: string, extraClass = '') {
    const dragging = dragSource?.kind === kind && dragSource.id === id
    const over = dragOver?.kind === kind && dragOver.id === id
    return {
      class: `drag-item${extraClass}${dragging ? ' is-dragging' : ''}${over ? ' drag-over' : ''}`,
      draggable: true,
      onPointerDownCapture(e: PointerEvent) {
        // Native dragstart targets the draggable ancestor, even for a press on a button.
        pressedControl.current = e.target instanceof Element && Boolean(e.target.closest(INTERACTIVE))
      },
      onDragStart(e: DragEvent) {
        e.stopPropagation()
        if (pressedControl.current || (e.target instanceof Element && e.target.closest(INTERACTIVE))) {
          e.preventDefault()
          return
        }
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', id)
        }
        setDragSource({ kind, id })
        setDragOver(null)
      },
      onDragOver(e: DragEvent) {
        if (dragSource?.kind !== kind) return
        e.stopPropagation()
        if (dragging) return
        e.preventDefault()
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
        if (!over) setDragOver({ kind, id })
      },
      onDragLeave(e: DragEvent) {
        if (over && !(e.relatedTarget instanceof Node && e.currentTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) {
          setDragOver(null)
        }
      },
      onDrop(e: DragEvent) {
        if (dragSource?.kind !== kind) return
        e.stopPropagation()
        e.preventDefault()
        moveItem(dragSource, id)
        setDragSource(null)
        setDragOver(null)
      },
      onDragEnd(e: DragEvent) {
        e.stopPropagation()
        setDragSource(null)
        setDragOver(null)
      },
    }
  }

  function accountCard(kind: 'codex-acct' | 'claude-acct', id: string, multi: boolean, card: JSX.Element) {
    if (!multi && !minimalMode) return card
    return <div key={id} {...(multi ? dragProps(kind, id) : { class: 'drag-item' })}>{card}</div>
  }

  const codexCards = codex.map((slot, slotIdx) => {
    const slotCompact = Object.prototype.hasOwnProperty.call(codexCompactMap, slot.id)
      ? Boolean(codexCompactMap[slot.id])
      : Boolean(effectiveData.codexCompact)
    const card = (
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
        minimalMode={minimalMode}
        warnThreshold={codexWarnThreshold}
        isPending={isPending}
        onPost={handlePost}
        onRequestReset={(accountId) => setResetConfirmAccountId(accountId)}
      />
    )
    return accountCard('codex-acct', slot.id, hasMulti, card)
  })

  const claudeCards = claudeState.showCard !== false && claude.map((slot, slotIdx) => {
    const card = (
      <ClaudeQuotaCard
        key={slot.id}
        slot={slot}
        slotIdx={slotIdx}
        hasMulti={claudeAccounts.length > 1}
        t={t}
        isVi={isVi}
        now={now}
        isCompact={Boolean(effectiveData.claudeCompact)}
        minimalMode={minimalMode}
        warnThreshold={codexWarnThreshold}
        isPending={isPending}
        onOpenSettings={() => openSettings('claude')}
        onOpenInstallGuide={() => setInstallGuideTab('claude')}
        npmAvailable={npmAvailable} installingClaude={installingClaude}
        onPost={handlePost}
      />
    )
    return accountCard('claude-acct', slot.id, claude.length > 1, card)
  })

  const sections = {
    codex: codexCards,
    claude: claudeCards,
    agy: (
      <AgyQuotaCard
        data={effectiveData}
        t={t}
        agyLogo={agyLogo}
        now={now}
        isCompact={Boolean(effectiveData.agyCompact)}
        minimalMode={minimalMode}
        isPending={isPending}
        onPost={handlePost}
      />
    ),
    bee: beeState.showCard !== false && (
      <BeePlatformCard
        bee={beeState}
        t={t}
        isVi={isVi}
        isPending={isPending}
        onOpenSettings={() => openSettings('bee')}
        onPost={handlePost}
      />
    ),
    tokens: (
      <TokenTable
        data={effectiveData}
        t={t}
        isVi={isVi}
        minimalMode={minimalMode}
        isPending={isPending}
        onPost={handlePost}
      />
    ),
    running: Array.isArray(effectiveData.running) && effectiveData.running.length > 0 && (
      <RunningCard
        running={effectiveData.running}
        sessions={Array.isArray(effectiveData.sessions) ? effectiveData.sessions : []}
        codexAccounts={codex}
        t={t}
        isPending={isPending}
        onPost={handlePost}
      />
    ),
  }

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
        npmAvailable={npmAvailable} installingCodex={installingCodex}
        codexAccountCount={rawAccounts.length} claudeAccountCount={claudeAccounts.length}
        onOpenSettings={() => openSettings('general')}
        onOpenInstallGuide={() => setInstallGuideTab('codex')} />

      {cardOrder.map(id => {
        if (minimalMode && id === otherQuotaId) return null
        if (minimalMode && id === gridId) {
          return (
            <div key={id} {...dragProps('section', id, ' minimal-quota-grid')}>
              {quotaSections.map(provider => sections[provider])}
            </div>
          )
        }
        return sections[id] && <div key={id} {...dragProps('section', id)}>{sections[id]}</div>
      })}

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
          updates={effectiveData.updates}
          codexStatus={effectiveData.codexStatus}
          checkingUpdates={isPending('checkUpdates')}
          updatingCodexCli={installingCodex}
          updatingClaudeCli={installingClaude}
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
          missing={{ codex: effectiveData.codexStatus === 'missing', claude: claudeState.status === 'missing' }}
          npmAvailable={npmAvailable} installingCodex={installingCodex} installingClaude={installingClaude}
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
