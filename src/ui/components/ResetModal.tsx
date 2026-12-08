import { useEffect } from 'preact/hooks'
import type { CodexAccountSlot, WebviewStrings } from '../types'

interface ResetModalProps {
  slot: CodexAccountSlot
  availCount: number
  t: WebviewStrings
  onCancel: () => void
  onConfirm: () => void
}

export function ResetModal({ slot, availCount, t, onCancel, onConfirm }: ResetModalProps) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onCancel()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onCancel])

  return (
    <div
      class="modal-backdrop"
      id="resetModalBackdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-title">
          {t.resetConfirmTitle}{slot.label ? ` (${slot.label})` : ''}
        </div>
        <div class="modal-body">
          {t.resetConfirmBodyPrefix}{availCount}{t.resetConfirmBodySuffix}
        </div>
        <div class="modal-actions">
          <button type="button" class="btn" id="btnCancelReset" onClick={onCancel}>
            {t.cancel}
          </button>
          <button type="button" class="btn primary" id="btnConfirmReset" onClick={onConfirm}>
            {t.resetConfirmBtn}
          </button>
        </div>
      </div>
    </div>
  )
}
