import { useState, useEffect } from 'react';
import { Modal } from './Modal';
import { X, AlertTriangle, CheckCircle, XCircle, ExternalLink } from 'lucide-react';
import { Text } from './Text';
import { SafeLink } from './SafeLink';
import { useT } from '../i18n';

interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (decision: 'approve' | 'reject', notes: string) => void;
  initialDecision?: 'approve' | 'reject';
  initialNotes?: string;
  evidenceUrl?: string;
  /** When set, the modal confirms a batch action affecting this many tasks. */
  affectedCount?: number;

  /** Optional error to surface while the modal is open (e.g. validation or
   *  submission failures). */
  error?: string | null;

  /** Simple confirmation mode — shows a generic title/message with Confirm/Cancel. */
  simpleConfirm?: {
    title: string;
    message: string;
    confirmLabel?: string;
  };

  /** When true, the action is already in flight — the modal locks its
   *  controls so the confirmation can never fire twice. Belt-and-braces
   *  alongside the single-flight guard in the vault service. */
  isSubmitting?: boolean;
}

/**
 * ConfirmationModal component for validation approval/rejection.
 * 
 * Features:
 * - Focus trapping for accessibility
 * - Escape key support
 * - Accessible labels and roles (aria-modal)
 * - Captures verifier notes
 * - States irreversible on-chain consequence
 * - Shows evidence link if present
 */
export function ConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  initialDecision,
  initialNotes = '',
  evidenceUrl,
  affectedCount,
  error,
  simpleConfirm,
  isSubmitting = false,
}: ConfirmationModalProps) {
  const t = useT();
  const [decision, setDecision] = useState<'approve' | 'reject' | null>(initialDecision || null);
  const [notes, setNotes] = useState(initialNotes);

  useEffect(() => {
    if (isOpen) {
      setDecision(initialDecision || null);
      setNotes(initialNotes);
    }
  }, [isOpen, initialDecision, initialNotes]);

  const handleConfirm = () => {
    if (decision) {
      onConfirm(decision, notes);
    }
  };

  const isConfirmDisabled = !decision || (decision === 'reject' && !notes.trim());

    return (
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        ariaLabelledBy="modal-title"
        overlayClassName="fixed inset-0 z-[var(--z-index-modal)] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
        contentClassName="modal-content-default rounded-xl max-w-lg w-full overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border)] flex justify-between items-center bg-[var(--surface)]">
          <Text role="title" as="h2" id="modal-title" className="text-[var(--text)]">
            {simpleConfirm ? simpleConfirm.title : t('common.confirmValidation')}
          </Text>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="p-2 text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--hover)] transition-colors rounded-full disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label={t('common.closeModal')}
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-6 py-6 flex flex-col gap-6 overflow-y-auto max-h-[70vh]">
          {error && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded border px-4 py-3 text-sm"
              style={{ borderColor: 'var(--danger)', color: 'var(--danger)', background: 'var(--danger-transparent)' }}
            >
              {error}
            </div>
          )}
          {simpleConfirm ? (
            <Text role="body" as="p" className="text-[var(--muted)]">
              {simpleConfirm.message}
            </Text>
          ) : (
            <>
              {typeof affectedCount === 'number' && affectedCount > 0 && (
                <div
                  data-testid="batch-affected-count"
                  className="p-3 rounded-lg bg-[var(--surface)] border border-[var(--border)]"
                >
                  <Text role="body" as="p" className="text-[var(--muted)]">
                    {t('common.affectedValidations', { count: affectedCount })}
                  </Text>
                </div>
              )}

              <div className="flex flex-col gap-3">
                <Text role="body" as="span" className="font-semibold text-[var(--muted)]">
                  {t('common.finalDecision')}
                </Text>
                <div className="grid grid-cols-2 gap-4">
                  <button
                    onClick={() => setDecision('approve')}
                    disabled={isSubmitting}
                    className={`flex items-center justify-center gap-2 p-3 rounded-lg border-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                      decision === 'approve'
                        ? 'border-[var(--success)] bg-[var(--success-transparent)] text-[var(--success-text)]'
                        : 'border-[var(--border)] hover:border-[var(--success)]'
                    }`}
                  >
                    <CheckCircle size={18} />
                    <span className="font-medium">{t('common.approve')}</span>
                  </button>
                  <button
                    onClick={() => setDecision('reject')}
                    disabled={isSubmitting}
                    className={`flex items-center justify-center gap-2 p-3 rounded-lg border-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                      decision === 'reject'
                        ? 'border-[var(--danger)] bg-[var(--danger-transparent)] text-[var(--danger-text)]'
                        : 'border-[var(--border)] hover:border-[var(--danger)]'
                    }`}
                  >
                    <XCircle size={18} />
                    <span className="font-medium">{t('common.reject')}</span>
                  </button>
                </div>
              </div>

              {decision && (
                <div
                  className="p-4 rounded-lg flex gap-3 border"
                  style={
                    decision === 'approve'
                      ? {
                          background: 'var(--warning-transparent)',
                          color: 'var(--warning-text)',
                          borderColor: 'var(--warning)',
                        }
                      : {
                          background: 'var(--accent-transparent)',
                          color: 'var(--accent)',
                          borderColor: 'var(--accent)',
                        }
                  }
                >
                  <AlertTriangle className="flex-shrink-0" size={20} />
                  <div>
                    <Text role="caption" as="p" className="font-bold mb-1">
                      {decision === 'approve'
                        ? t('common.irreversibleAction')
                        : t('common.actionNotification')}
                    </Text>
                    <Text role="caption" as="p">
                      {decision === 'approve'
                        ? t('common.approvalWarning')
                        : t('common.rejectionWarning')}
                    </Text>
                  </div>
                </div>
              )}

              {evidenceUrl && (
                <div className="flex flex-col gap-2">
                  <Text role="body" as="span" className="font-semibold text-[var(--muted)] text-sm">
                    {t('common.reviewEvidence')}
                  </Text>
                  <SafeLink
                    href={evidenceUrl}
                    className="flex items-center gap-2 text-sm text-[var(--accent)] hover:underline w-fit"
                  >
                    <ExternalLink size={14} />
                    {t('common.viewSubmittedProof')}
                  </SafeLink>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <label htmlFor="modal-notes">
                  <Text role="body" as="span" className="font-semibold text-[var(--muted)] text-sm">
                                          {t('common.verificationNotes')} {decision === 'reject' && <span className="text-[var(--danger)]">*</span>}
                  </Text>
                </label>
                <textarea
                  id="modal-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={isSubmitting}
                  placeholder={
                    decision === 'reject'
                      ? t('common.rejectionReasonRequiredPlaceholder')
                      : t('common.optionalCommentsPlaceholder')
                  }
                  className="w-full min-h-[100px] p-3 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] focus:ring-[length:var(--focus-ring-width)] focus:ring-[var(--focus-ring-color)] focus:ring-offset-[length:var(--focus-ring-offset)] focus:border-transparent outline-none transition-all text-sm"
                />
                {decision === 'reject' && !notes.trim() && (
                  <Text role="caption" as="span" className="text-[var(--danger-text)]">
                    {t('common.notesRequiredForRejection')}
                  </Text>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[var(--border)] bg-[var(--surface)] flex justify-end gap-3">
          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 text-sm font-medium text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--hover)] rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={simpleConfirm ? () => onConfirm('approve', '') : handleConfirm}
            disabled={simpleConfirm ? isSubmitting : isConfirmDisabled || isSubmitting}
            className="px-6 py-2 text-sm font-bold rounded-lg transition-all shadow-md active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
            style={
              simpleConfirm
                ? { background: 'var(--danger)', color: 'var(--accent-fg)' }
                : decision === 'approve'
                ? { background: 'var(--success)', color: 'var(--accent-fg)' }
                : decision === 'reject'
                ? { background: 'var(--danger)', color: 'var(--accent-fg)' }
                : { background: 'var(--accent)', color: 'var(--accent-fg)' }
            }
          >
            {isSubmitting
              ? t('common.submitting')
              : simpleConfirm
              ? (simpleConfirm.confirmLabel || t('common.confirm'))
              : decision
              ? t('common.confirmDecision', {
                  decision: t(decision === 'approve' ? 'common.approve' : 'common.reject'),
                })
              : t('common.confirm')}
          </button>
        </div>
      </Modal>
    );
}
