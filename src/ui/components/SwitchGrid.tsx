import { ClaudeLogo, CodexLogoIcon, PinIcon, SettingsIcon, SpinnerIcon } from '../icons'
import type { PanelData, PostMessageFn, WebviewStrings } from '../types'
import { CliInstallButton } from './InstallGuideModal'

interface SwitchGridProps {
  data: PanelData
  t: WebviewStrings
  isVi: boolean
  codexAccountCount: number
  npmAvailable: boolean
  installingCodex: boolean
  claudeAccountCount: number
  onOpenSettings: () => void
  isPending: (key: string) => boolean
  onPost: PostMessageFn
  onOpenInstallGuide?: () => void
}

export function SwitchGrid({
  data, t, isVi, codexAccountCount, claudeAccountCount, onOpenSettings, isPending, onPost, onOpenInstallGuide,
  npmAvailable, installingCodex,
}: SwitchGridProps) {
  const isOff = data.offState !== 'enabled'
  const isAuto = data.offState === 'auto'
  const beePrimary = Boolean(
    data.beeApi?.mode === 'primary' &&
    data.beeApi.hasApiKey &&
    Array.isArray(data.beeApi.models) &&
    data.beeApi.models.length > 0,
  )
  const routerOff = isOff && !beePrimary
  const hasSession = Boolean(data.selectedSessionId)

  const swOffInfo = isVi
    ? 'Áp dụng cho Codex CLI và Claude CLI trong mọi hội thoại. Beeknoee API ở chế độ Ưu tiên vẫn hoạt động khi tắt.'
    : 'Controls Codex CLI and Claude CLI across all conversations. Beeknoee API in Primary mode stays available when switched off.'

  const swPriorityInfo = isVi
    ? `Áp dụng riêng cho hội thoại đang chọn (${hasSession ? (data.priorityInherited ? 'đang theo Mặc định' : 'đang Tuỳ chỉnh riêng') : 'chưa chọn hội thoại'}).\n• BẬT: Agent sẽ chủ động đẩy hầu hết việc tốn token (kể cả việc khó) sang Codex làm trước.\n• Nút "Mặc định": Tự động bật sẵn cho mọi hội thoại mới mở.`
    : `Applies to the selected conversation (${hasSession ? (data.priorityInherited ? 'inheriting Default' : 'Custom for this chat') : 'no chat selected'}).\n• ON: Agent proactively delegates heavy tasks (including hard ones) to Codex first.\n• "Default" button: Auto-enables Priority for every new conversation.`

  const swGuardInfo = isVi
    ? `Bảo vệ hạn mức 5 giờ trên toàn bộ tài khoản Codex.\n• Khi tài khoản đang dùng tụt xuống ≤ ${data.reservePercent}%, plugin tự động chuyển sang tài khoản Codex khác còn hạn mức.\n• Chỉ tạm dừng khi TẤT CẢ tài khoản không bị khoá đều ≤ ${data.reservePercent}%.`
    : `Protects your 5-hour quota across all Codex accounts.\n• When the active account drops to ≤ ${data.reservePercent}%, the plugin automatically fails over to another available account.\n• Only pauses when ALL unlocked accounts are ≤ ${data.reservePercent}%.`

  const swModeInfo = isVi
    ? `Quyền thao tác file của Codex cho hội thoại đang chọn (${hasSession ? (data.writeInherited ? 'đang theo Mặc định' : 'đang Tuỳ chỉnh riêng') : 'chưa chọn hội thoại'}).\n• Chế độ Đọc: Codex chỉ đọc/phân tích và trả patch gợi ý, không tự sửa file.\n• Chế độ Sửa: Codex được phép tạo/sửa file trực tiếp trong thư mục dự án.\n• Nút "Mặc định": Áp dụng sẵn cho mọi hội thoại mới mở.`
    : `Controls file permissions for Codex in this conversation (${hasSession ? (data.writeInherited ? 'inheriting Default' : 'Custom for this chat') : 'no chat selected'}).\n• Read mode: Codex is read-only and returns suggestions/patches.\n• Write mode: Codex may create and edit files directly in the open workspace.\n• "Default" button: Applies automatically to all new conversations.`

  const swWriteWarnInfo = isVi
    ? 'Cảnh báo: Chế độ Sửa đang BẬT cho hội thoại này.\n• Codex được phép trực tiếp tạo và chỉnh sửa file trong thư mục dự án đang mở.\n• Codex vẫn bị chặn xoá file, cài gói mới hoặc chạy git push/reset.\n• Sau khi Codex sửa xong, agent chính sẽ rà soát lại git diff và kiểm tra build/test trước khi báo hoàn thành.'
    : 'Warning: Write mode is ON for this conversation.\n• Codex is allowed to directly create and edit files inside the open project folder.\n• Codex is still blocked from deleting files, installing packages, or running git push/reset.\n• After Codex finishes, the main agent reviews git diff and verifies build/test before reporting done.'

  const writeWarnActive = !routerOff && data.writeOn
  const smartOn = data.accountStrategy !== 'sticky'
  const offPending = isPending('toggleOff')
  const smartPending = isPending('toggleAccountStrategy')
  const guardPending = isPending('toggleGuard')
  const priorityDefaultPending = isPending('togglePriorityDefault')
  const priorityPending = isPending('togglePriority')
  const writeDefaultPending = isPending('toggleWriteDefault')
  const writePending = isPending('toggleWrite')
  const addCodexPending = isPending('addCodexAccount')
  const addClaudePending = isPending('addClaudeAccount')
  const addCodexTip = isVi
    ? 'Thêm tài khoản / workspace Codex mới (tự chuyển khi hết quota)'
    : 'Add another Codex account / workspace (auto-failover)'
  const addClaudeTip = isVi ? 'Thêm tài khoản Claude' : 'Add Claude account'

  const codexToggleText = isOff ? (isAuto ? t.badgeAuto : t.badgeOff) : t.badgeOn
  const codexToggleCls = isOff ? ' is-off' : ' is-on'
  const codexToggleTip = `${codexToggleText} → ${isOff ? t.badgeOn : t.badgeOff}\n${swOffInfo}`

  return (
    <div class="section">
      <div class="section-title">
        <span class="title-left">
          <span>{t.sectionSwitches}</span>
        </span>
        <span class="title-right ctrl-title-actions">
          {data.codexStatus !== 'missing' && codexAccountCount < 10 && (
            <button type="button" class="ctrl-add-btn"
              disabled={data.authBusy !== 'idle' || addCodexPending}
              data-tip={addCodexTip} aria-label={addCodexTip}
              onClick={() => onPost({ type: 'addCodexAccount' })}>
              {addCodexPending ? <SpinnerIcon /> : (
                <><CodexLogoIcon /><span class="ctrl-add-plus" aria-hidden="true">+</span></>
              )}
            </button>
          )}
          {data.claudeCli?.status !== 'missing' && claudeAccountCount < 10 && (
            <button type="button" class="ctrl-add-btn is-claude" disabled={addClaudePending}
              data-tip={addClaudeTip} aria-label={addClaudeTip}
              onClick={() => onPost({ type: 'addClaudeAccount' })}>
              {addClaudePending ? <SpinnerIcon /> : (
                <><ClaudeLogo /><span class="ctrl-add-plus" aria-hidden="true">+</span></>
              )}
            </button>
          )}
          <button type="button" class="ctrl-icon-btn" data-tip={t.settingsTip}
            aria-label={t.settingsTip} onClick={onOpenSettings}>
            <SettingsIcon />
          </button>
          <button
            type="button"
            class={`bee-mode-text codex-off-text${codexToggleCls}${offPending ? ' is-pending' : ''}`}
            disabled={offPending}
            data-tip={codexToggleTip}
            aria-label={codexToggleTip}
            onClick={() => onPost({ type: 'toggleOff' })}
          >
            {offPending ? <SpinnerIcon /> : codexToggleText}
          </button>
        </span>
      </div>
      <div class="switch-grid">
        <div class="switch-row">
          <div class="switch-label">
            <span class="switch-name">{t.swSmartName}</span>
            <span class="info-dot" data-tip={t.swSmartInfo} aria-label={t.swSmartInfo}>!</span>
          </div>
          <button
            type="button"
            class={`toggle${smartOn ? ' on' : ''}${smartPending ? ' is-pending' : ''}`}
            disabled={isOff || smartPending}
            data-tip={t.swSmartTip}
            onClick={() => onPost({ type: 'toggleAccountStrategy' })}
          />
        </div>

        <div class="switch-row">
          <div class="switch-label">
            <span class="switch-name">{t.swGuardPrefix}{data.reservePercent}%</span>
            <span class="info-dot" data-tip={swGuardInfo} aria-label={swGuardInfo}>!</span>
          </div>
          <button
            type="button"
            class={`toggle${data.guardOn ? ' on' : ''}${guardPending ? ' is-pending' : ''}`}
            disabled={guardPending}
            data-tip={t.swGuardTip}
            onClick={() => onPost({ type: 'toggleGuard' })}
          />
        </div>

        <div class="switch-row">
          <div class="switch-label">
            <span class="switch-name">{t.swPriorityName}</span>
            <span class="info-dot" data-tip={swPriorityInfo} aria-label={swPriorityInfo}>!</span>
          </div>
          <div class="switch-controls">
            <button
              type="button"
              class={`default-btn${data.priorityDefault ? ' on' : ''}${priorityDefaultPending ? ' is-pending' : ''}`}
              disabled={priorityDefaultPending}
              data-tip={t.swPriorityDefaultTip}
              aria-label={t.swPriorityDefaultTip}
              onClick={() => onPost({ type: 'togglePriorityDefault' })}
            >
              {priorityDefaultPending ? <SpinnerIcon /> : <PinIcon />}
            </button>
            <button
              type="button"
              class={`toggle${data.priorityOn ? ' on' : ''}${priorityPending ? ' is-pending' : ''}`}
              disabled={routerOff || !hasSession || priorityPending}
              data-tip={t.swPriorityTip}
              onClick={() => onPost({ type: 'togglePriority', sessionId: data.selectedSessionId })}
            />
          </div>
        </div>

        <div class="switch-row">
          <div class="switch-label">
            <span class="switch-name">{data.writeOn ? t.swModeWrite : t.swModeRead}</span>
            <span
              class={writeWarnActive ? 'info-dot warn-active' : 'info-dot'}
              data-tip={swModeInfo}
              data-tip-warn={writeWarnActive ? swWriteWarnInfo : undefined}
              aria-label={swModeInfo}
            >
              !
            </span>
          </div>
          <div class="switch-controls">
            <button
              type="button"
              class={`default-btn warn${data.writeDefault ? ' on' : ''}${writeDefaultPending ? ' is-pending' : ''}`}
              disabled={writeDefaultPending}
              data-tip={t.swWriteDefaultTip}
              aria-label={t.swWriteDefaultTip}
              onClick={() => onPost({ type: 'toggleWriteDefault' })}
            >
              {writeDefaultPending ? <SpinnerIcon /> : <PinIcon />}
            </button>
            <button
              type="button"
              class={`toggle warn${data.writeOn ? ' on' : ''}${writePending ? ' is-pending' : ''}`}
              disabled={routerOff || !hasSession || writePending}
              data-tip={t.swModeTip}
              onClick={() => onPost({ type: 'toggleWrite', sessionId: data.selectedSessionId })}
            />
          </div>
        </div>
      </div>

      {data.codexStatus === 'missing' && (
        <div class="alert err alert-action-row">
          <span dangerouslySetInnerHTML={{ __html: t.alertMissingHtml }} />
          <div class="alert-actions">
            <CliInstallButton tool="codex" t={t} onPost={onPost} npmAvailable={npmAvailable} installing={installingCodex} />
            <button type="button" class="btn alert-guide-btn" onClick={() => onOpenInstallGuide?.()}>
              {t.installGuideBtn}
            </button>
          </div>
        </div>
      )}
      {data.codexStatus === 'login' && (
        <div class="alert" dangerouslySetInnerHTML={{ __html: t.alertLoginHtml }} />
      )}
      {isOff && isAuto && (
        <div class="alert">
          {t.alertAutoPrefix}{data.reservePercent}{t.alertAutoMid}{data.reservePercent}{t.alertAutoSuffix}
        </div>
      )}
      {isOff && !isAuto && <div class="alert">{t.alertOff}</div>}
    </div>
  )
}
