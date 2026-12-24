import { formatVerifierAmount } from '../utils/verifierFormat';
import { formatDate } from '../utils/format';
import { useLocale, useT } from '../i18n/LocaleContext';
import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Breadcrumb from '../components/Breadcrumb';
import { Text } from '../components/Text';
import { useVerifierStore } from '../Zustand/Store';
import { useOptionalWallet } from '../context/WalletContext';
import { useApprovalStatus } from '../hooks/useApprovalStatus';
import { AddressDisplay } from '../components/AddressDisplay';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { SafeLink } from '../components/SafeLink';
import { Skeleton } from '../components/Skeleton';
import { isCriteriaGateOpen } from '../utils/criteriaGate';
import { classifyEvidenceUrl, EVIDENCE_BADGE_COLORS } from '../utils/evidenceKind';
import { clearNotesDraft, readNotesDraft, writeNotesDraft } from '../utils/notesDraft';
import { daysRemaining } from '../utils/dashboard';
import { useCurrentTime } from '../hooks/useCurrentTime';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useOnRecovered } from '../hooks/useOnRecovered';
import { logger } from '../utils/logger';

const NOTES_DRAFT_WRITE_DELAY_MS = 300;

function useNotesDraft(taskId: string | undefined) {
  const [notes, setNotes] = useState(() => {
    if (!taskId) return '';
    try {
      return readNotesDraft(taskId);
    } catch {
      return '';
    }
  });

  useEffect(() => {
    if (!taskId) {
      setNotes('');
      return;
    }
    try {
      setNotes(readNotesDraft(taskId));
    } catch {
      setNotes('');
    }
  }, [taskId]);

  useEffect(() => {
    if (!taskId) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      try {
        if (notes.trim().length > 0) {
          writeNotesDraft(taskId, notes);
        } else {
          clearNotesDraft(taskId);
        }
      } catch (err) {
        logger.warn('[ValidationDetail] Failed to persist notes draft:', err);
      }
    }, NOTES_DRAFT_WRITE_DELAY_MS);

    return () => window.clearTimeout(timeoutId);
  }, [notes, taskId]);

  const clearDraft = () => {
    if (!taskId) return;
    try {
      clearNotesDraft(taskId);
    } catch (err) {
      logger.warn('[ValidationDetail] Failed to clear notes draft:', err);
    }
    setNotes('');
  };

  return { notes, setNotes, clearDraft };
}

export default function ValidationDetail() {
  const t = useT();
  const { locale } = useLocale();
  const { vaultId } = useParams<{ vaultId: string }>();
  const navigate = useNavigate();
  const now = useCurrentTime();
  
  const pendingValidations = useVerifierStore((state) => state.pendingValidations);
  const queueStatus = useVerifierStore((state) => state.queueStatus) ?? 'ready';
  const queueError = useVerifierStore((state) => state.queueError) ?? null;
  const approveValidation = useVerifierStore((state) => state.approveValidation);
  const rejectValidation = useVerifierStore((state) => state.rejectValidation);
  const loadQueue = useVerifierStore((state) => state.loadQueue);
  const flushDecisions = useVerifierStore((state) => state.flushDecisions);
  const validationHistory = useVerifierStore((state) => state.validationHistory);
  const pendingDecisions = useVerifierStore((state) => state.pendingDecisions);

  // Flush any decision still in its undo window when the tab goes away.
  useEffect(() => {
    const flush = () => { void flushDecisions?.(); };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [flushDecisions]);

  useEffect(() => {
    if (typeof loadQueue === 'function') void loadQueue();
  }, [loadQueue]);

  useOnRecovered(() => {
    if (typeof loadQueue === 'function') void loadQueue({ force: true });
  });

  const [confirmAction, setConfirmAction] = useState<'approve' | 'reject' | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [checkedCriteria, setCheckedCriteria] = useState<Set<string>>(new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Synchronous guard: state alone cannot stop a second confirm click that
  // lands before the modal has re-rendered/closed.
  const submitLockRef = useRef(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionInfo, setActionInfo] = useState<string | null>(null);
  const wallet = useOptionalWallet();
  const connectedAddress = wallet?.address ?? null;

  // Input validation & boundary handling for vaultId and store state
  const cleanVaultId = typeof vaultId === 'string' ? vaultId.trim() : '';
  const taskList = Array.isArray(pendingValidations) ? pendingValidations : [];
  // During the undo window the task already sits in history; keep showing
  // it here (with the Undo toast) until the decision settles.
  const pendingDecisionIds = new Set(
    Object.values(pendingDecisions ?? {}).flatMap((entry) => entry.taskIds),
  );
  const historyList = Array.isArray(validationHistory) ? validationHistory : [];
  const task =
    taskList.find((t) => Boolean(t) && t.id === cleanVaultId) ??
    historyList.find(
      (t) => Boolean(t) && t.id === cleanVaultId && pendingDecisionIds.has(t.id),
    );
  useDocumentTitle(task?.vaultName ? t('verifier.detail.documentTitle', { name: task.vaultName }) : '');
  const { notes, setNotes, clearDraft } = useNotesDraft(task?.id);
  const approval = useApprovalStatus(task?.vaultId, task?.milestoneId);
  const approvalStatus = approval.status;
  const approvalThreshold = approvalStatus?.approvalThreshold ?? 1;
  const isMultiApprover = approvalThreshold > 1;
  const walletAlreadyApproved = Boolean(
    connectedAddress && approvalStatus?.approvals.includes(connectedAddress),
  );
  const approveLocked = walletAlreadyApproved || (isMultiApprover && Boolean(approvalStatus?.isApproved));

  // Deduplicate and sanitize criteria strings
  const rawCriteria = Array.isArray(task?.criteria) ? task.criteria : [];
  const sanitizedCriteria = Array.from(
    new Set(rawCriteria.map((c) => (typeof c === 'string' ? c.trim() : '')).filter(Boolean))
  );

  const remaining = task?.deadline ? daysRemaining(task.deadline, now) : 0;
  const safeRemaining = Number.isNaN(remaining) ? 0 : remaining;

  useEffect(() => {
    setCheckedCriteria(new Set());
    setActionError(null);
    setActionInfo(null);
    setIsSubmitting(false);
  }, [task?.id]);

  if (!task || !task.id) {
    if (queueStatus === 'idle' || queueStatus === 'loading') {
      return (
        <div className="flex flex-col gap-6 p-6" aria-label={t('verifier.detail.loading')}>
          <Skeleton height={32} width="40%" ariaLabel={t('verifier.detail.loadingHeader')} />
          <Skeleton height={180} width="100%" ariaLabel={t('verifier.detail.loadingSummary')} />
          <Skeleton height={160} width="100%" ariaLabel={t('verifier.detail.loadingEvidence')} />
        </div>
      );
    }

    if (queueStatus === 'error') {
      return (
        <div className="p-12 flex flex-col items-center gap-4">
          <div
            role="alert"
            className="w-full max-w-lg p-4 rounded-lg flex flex-wrap items-center justify-between gap-3 text-sm font-medium"
            style={{
              background: 'var(--danger-transparent, rgba(239, 68, 68, 0.1))',
              color: 'var(--danger, #ef4444)',
              border: '1px solid var(--danger, #ef4444)',
            }}
          >
            <span>{queueError ?? t('verifier.detail.queueError')}</span>
            <button
              type="button"
              onClick={() => {
                if (typeof loadQueue === 'function') void loadQueue({ force: true });
              }}
              className="px-3 py-1.5 rounded text-sm font-medium transition cursor-pointer"
              style={{
                background: 'var(--danger, #ef4444)',
                color: 'var(--danger-fg)',
                border: 'none',
              }}
            >
              {t('verifier.detail.retry')}
            </button>
          </div>
          <button
            onClick={() => navigate('/verifier/queue')}
            className="px-6 py-2 rounded transition font-medium"
            style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            {t('verifier.detail.return')}
          </button>
        </div>
      );
    }

    return (
      <div className="p-12 text-center flex flex-col items-center gap-4">
        <Text role="display" as="h2">{t('verifier.detail.notFound')}</Text>
        <Text role="body" as="p" style={{ color: 'var(--muted)' }}>
          {t('verifier.detail.missing')}
        </Text>
        <button
          onClick={() => navigate('/verifier/queue')}
          className="px-6 py-2 rounded transition font-medium"
          style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
        >
          {t('verifier.detail.return')}
        </button>
      </div>
    );
  }

  const toggleCriterion = (criterion: string) => {
    setCheckedCriteria((prev) => {
      const next = new Set(prev);
      if (next.has(criterion)) {
        next.delete(criterion);
      } else {
        next.add(criterion);
      }
      return next;
    });
  };

  const gateOpen = isCriteriaGateOpen(sanitizedCriteria, checkedCriteria);

  const handleOpenModal = (action: 'approve' | 'reject') => {
    if (action === 'approve' && !gateOpen) {
      setActionError(t('verifier.detail.gateClosed'));
      return;
    }
    if (action === 'approve' && approveLocked) {
      setActionError(t('verifier.detail.alreadyApproved'));
      return;
    }
    setActionError(null);
    setConfirmAction(action);
    setIsModalOpen(true);
  };

  const executeAction = (decision: 'approve' | 'reject', modalNotes: string) => {
    // Single-flight / idempotency guard
    if (isSubmitting || submitLockRef.current) {
      return;
    }

    // Invariant check: Approval requires criteria gate to be open
    if (decision === 'approve' && !gateOpen) {
      setActionError(t('verifier.detail.gateFailed'));
      setIsModalOpen(false);
      return;
    }

    if (decision === 'approve' && approveLocked) {
      setActionError(t('verifier.detail.alreadyApproved'));
      setIsModalOpen(false);
      return;
    }

    // Invariant check: Rejection requires non-empty notes
    if (decision === 'reject' && !modalNotes.trim()) {
      setActionError(t('verifier.detail.reasonRequired'));
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    setActionError(null);

    try {
      // The store applies the decision optimistically and holds submission
      // for the undo window, so close the modal at once to leave the Undo
      // toast reachable, then navigate only once the decision settles.
      // Undo/cancel returns the task to the queue and keeps us here; a
      // submission failure rolls back and keeps the notes draft for retry.
      const result = decision === 'approve'
        ? approveValidation(task.id, modalNotes)
        : rejectValidation(task.id, modalNotes);

      if (result && typeof (result as Promise<unknown>).then === 'function') {
        setIsModalOpen(false);
            const stillPending =
              typeof useVerifierStore.getState === 'function' &&
              useVerifierStore
                .getState()
                .pendingValidations?.some((t) => t.id === task.id);
            if (stillPending) {
              submitLockRef.current = false;
              setIsSubmitting(false);
              return;
            }
        (result as Promise<void | string>)
          .then((outcome) => {
            clearDraft();
            if (decision === 'approve') {
              if (typeof loadQueue === 'function') void loadQueue({ force: true });
              void approval.refresh();
              const info = typeof outcome === 'string' && outcome.trim() ? outcome : null;
              if (info) {
                setActionInfo(info);
                return;
              }
              if (isMultiApprover) {
                // Stay on the page to show the updated approval progress.
                return;
              }
            }
            navigate('/verifier/queue');
          })
          .catch((err) => {
            const message = err instanceof Error ? err.message : t('verifier.detail.failed');
            logger.error('[ValidationDetail] Action execution failed:', err);
            setActionError(message);
          })
          .finally(() => {
            submitLockRef.current = false;
            setIsSubmitting(false);
          });
      } else {
        clearDraft();
        setIsModalOpen(false);
        navigate('/verifier/queue');
        submitLockRef.current = false;
        setIsSubmitting(false);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : t('verifier.detail.failed');
      logger.error('[ValidationDetail] Action execution failed:', err);
      setActionError(message);
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const vaultName = task.vaultName || t('verifier.detail.unnamed');
  const owner = task.owner || t('verifier.detail.unknownOwner');
  const amount = formatVerifierAmount(task.amount || '0 USDC', locale);
  const milestone = task.milestone || t('verifier.detail.untitled');

  return (
    <div className="flex flex-col gap-6 p-6 relative">
      <header>
        <Breadcrumb
          segments={[
            { label: t('verifier.detail.home'), to: '/' },
            { label: t('verifier.detail.queue'), to: '/verifier/queue' },
            { label: vaultName },
          ]}
          style={{ marginBottom: 'var(--spacing-4)' }}
        />
        <button
          onClick={() => navigate('/verifier/queue')}
          className="mb-4 text-sm font-medium transition"
          style={{ color: 'var(--muted)' }}
        >
          {t('verifier.detail.back')}
        </button>
        <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-4">
          <div>
            <Text role="display" as="h1">{t('verifier.detail.title')}</Text>
            <Text role="body" as="p" className="mt-1" style={{ color: 'var(--muted)' }}>
              {t('verifier.detail.taskId', { id: task.id })}
            </Text>
          </div>
          <div
            className="px-4 py-2 rounded font-bold text-sm"
            style={{
              background: safeRemaining <= 3 ? 'var(--danger-transparent)' : 'var(--success-transparent)',
              color: safeRemaining <= 3 ? 'var(--danger)' : 'var(--success)',
            }}
          >
            {t('verifier.detail.remaining', { count: safeRemaining })}
          </div>
        </div>
      </header>

      {actionError && (
        <div
          role="alert"
          className="p-4 rounded-lg flex items-center justify-between text-sm font-medium"
          style={{
            background: 'var(--danger-transparent, rgba(239, 68, 68, 0.1))',
            color: 'var(--danger, #ef4444)',
            border: '1px solid var(--danger, #ef4444)',
          }}
        >
          <span>{actionError}</span>
          <button
            onClick={() => setActionError(null)}
            className="ml-4 font-bold text-xs underline cursor-pointer"
            aria-label={t('verifier.detail.dismissLabel')}
          >
            {t('verifier.detail.dismiss')}
          </button>
        </div>
      )}

      {actionInfo && (
        <div
          role="status"
          className="p-4 rounded-lg flex items-center justify-between text-sm font-medium"
          style={{
            background: 'var(--accent-transparent, rgba(59, 130, 246, 0.1))',
            color: 'var(--accent, #3b82f6)',
            border: '1px solid var(--accent, #3b82f6)',
          }}
        >
          <span>{actionInfo}</span>
          <button
            type="button"
            onClick={() => setActionInfo(null)}
            className="ml-4 font-bold text-xs underline cursor-pointer"
            aria-label={t('verifier.detail.dismissNotice')}
          >
            {t('verifier.detail.dismiss')}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <section className="p-6 border rounded-lg shadow-sm" style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}>
            <Text role="display" as="h2" className="mb-4">{t('verifier.detail.summary')}</Text>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Text role="body" as="p" className="text-sm" style={{ color: 'var(--muted)' }}>{t('verifier.detail.vaultName')}</Text>
                <Text role="body" as="p" className="font-medium">{vaultName}</Text>
              </div>
              <div>
                <Text role="body" as="p" className="text-sm" style={{ color: 'var(--muted)' }}>{t('verifier.detail.ownerWallet')}</Text>
                <span className="text-xs px-2 py-1 rounded font-mono block w-max mt-1" style={{ background: 'var(--surface-raised)', color: 'var(--text)' }}>
                  {owner}
                </span>
              </div>
              <div>
                <Text role="body" as="p" className="text-sm" style={{ color: 'var(--muted)' }}>{t('verifier.detail.amount')}</Text>
                <Text role="body" as="p" className="font-bold" style={{ color: 'var(--success)' }}>{amount}</Text>
              </div>
              <div>
                <Text role="body" as="p" className="text-sm" style={{ color: 'var(--muted)' }}>{t('verifier.detail.deadline')}</Text>
                <Text role="body" as="p" className="font-medium">{task.deadline ? formatDate(task.deadline, undefined, locale) : t('verifier.detail.noDeadline')}</Text>
              </div>
            </div>
          </section>

          <section className="p-6 border rounded-lg shadow-sm" style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}>
            <Text role="display" as="h2" className="mb-4">{t('verifier.detail.evidence')}</Text>
            <div className="p-4 border rounded mb-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              <Text role="body" as="p" className="font-bold">{t('verifier.detail.target')}</Text>
              <Text role="body" as="p" className="mt-1">{milestone}</Text>
            </div>
            
            <Text role="body" as="p" className="font-bold mb-2">{t('verifier.detail.proof')}</Text>
            {task.evidenceUrl && typeof task.evidenceUrl === 'string' && task.evidenceUrl.trim() ? (
              <div className="p-4 border rounded-lg" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
                {(() => {
                  const info = classifyEvidenceUrl(task.evidenceUrl);
                  if (!info) return null;
                  const kindLabels: Record<typeof info.kind, string> = {
                    github: 'GitHub',
                    figma: 'Figma',
                    ipfs: 'IPFS',
                    other: t('verifier.detail.other')
                  };
                  const brandColor = EVIDENCE_BADGE_COLORS[info.kind];
                  const colors = {
                    bg: `color-mix(in srgb, ${brandColor} 10%, transparent)`,
                    color: brandColor,
                  };
                  return (
                    <div className="flex items-center gap-3 mb-3">
                      <span
                        data-testid="evidence-kind-badge"
                        className="px-3 py-1 rounded-full text-xs font-semibold"
                        style={{ background: colors.bg, color: colors.color, border: `1px solid ${colors.color}` }}
                      >
                        {kindLabels[info.kind]}
                      </span>
                      <Text
                        role="body"
                        as="span"
                        data-testid="evidence-host"
                        className="text-sm font-mono"
                        style={{ color: 'var(--muted)' }}
                      >
                        {info.host}
                      </Text>
                    </div>
                  );
                })()}
                <SafeLink
                  href={task.evidenceUrl}
                  className="inline-block px-4 py-2 border rounded transition font-medium text-sm"
                  style={{
                    borderColor: 'var(--accent)',
                    color: 'var(--accent)',
                    background: 'var(--accent-transparent)',
                  }}
                >
                  {t('verifier.detail.viewEvidence')}
                </SafeLink>
              </div>
            ) : (
              <Text role="body" as="p" className="italic" style={{ color: 'var(--muted)' }}>{t('verifier.detail.noEvidence')}</Text>
            )}
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section className="p-6 border rounded-lg shadow-sm flex flex-col h-full" style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}>
            <Text role="display" as="h2" className="mb-4">{t('verifier.detail.actions')}</Text>

            {approvalStatus && approvalThreshold > 1 && (
              <div className="mb-6 flex flex-col gap-2" data-testid="approval-progress">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <Text role="body" as="span" className="font-medium">
                    {t('verifier.detail.approvals')}
                  </Text>
                  <Text role="body" as="span">
                    {t('verifier.detail.approvalCount', { approved: approvalStatus.approvedCount, required: approvalStatus.approvalThreshold })}
                  </Text>
                </div>
                <div
                  role="progressbar"
                  aria-label={t('verifier.detail.approvalProgress')}
                  aria-valuemin={0}
                  aria-valuenow={approvalStatus.approvedCount}
                  aria-valuemax={approvalStatus.approvalThreshold}
                  className="w-full h-2 rounded overflow-hidden"
                  style={{ background: 'var(--surface-raised)' }}
                >
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(0, (approvalStatus.approvedCount / approvalStatus.approvalThreshold) * 100))}%`,
                      height: '100%',
                      background: 'var(--accent)',
                    }}
                  />
                </div>
                {approvalStatus.approvals.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <Text role="caption" as="span" className="text-sm" style={{ color: 'var(--muted)' }}>
                      {t('verifier.detail.approvedBy')}
                    </Text>
                    <div className="flex flex-wrap gap-2">
                      {approvalStatus.approvals.map((approver) => (
                        <AddressDisplay key={approver} address={approver} />
                      ))}
                    </div>
                  </div>
                )}
                {walletAlreadyApproved && (
                  <Text role="body" as="p" className="text-sm" style={{ color: 'var(--muted)' }}>
                    {t('verifier.detail.alreadyApproved')}
                  </Text>
                )}
              </div>
            )}

            {sanitizedCriteria.length > 0 && (
              <fieldset className="mb-6 flex flex-col gap-2">
                <legend className="font-medium text-sm mb-2">
                  <Text role="body" as="span">{t('verifier.detail.criteria')}</Text>
                </legend>
                {sanitizedCriteria.map((criterion, idx) => (
                  <label
                    key={`${criterion}-${idx}`}
                    className="flex items-start gap-2 text-sm cursor-pointer"
                    style={{ color: 'var(--text)' }}
                  >
                    <input
                      type="checkbox"
                      checked={checkedCriteria.has(criterion)}
                      onChange={() => toggleCriterion(criterion)}
                      aria-label={criterion}
                      className="mt-0.5 accent-[var(--accent)] shrink-0"
                    />
                    {criterion}
                  </label>
                ))}
              </fieldset>
            )}
            
            <label className="flex flex-col gap-2 mb-6 flex-grow">
              <Text role="body" as="span" className="font-medium text-sm">{t('verifier.detail.notes')}</Text>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('verifier.detail.notesPlaceholder')}
                className="w-full rounded p-3 text-sm h-32 outline-none resize-none"
                style={{
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                }}
              />
            </label>

            <div className="flex flex-col gap-3 mt-auto">
              <button
                onClick={() => handleOpenModal('approve')}
                disabled={!gateOpen || isSubmitting || approveLocked}
                aria-disabled={!gateOpen || isSubmitting || approveLocked}
                className="w-full py-3 font-bold rounded transition disabled:opacity-50 disabled:cursor-not-allowed"
                style={{
                  background: gateOpen && !approveLocked ? 'var(--success)' : 'var(--muted)',
                  color: gateOpen ? 'var(--success-fg)' : 'var(--surface-raised)',
                  cursor: gateOpen && !isSubmitting && !approveLocked ? 'pointer' : 'not-allowed',
                  opacity: gateOpen && !isSubmitting && !approveLocked ? 1 : 0.5,
                }}
              >
                {isSubmitting && confirmAction === 'approve' ? t('verifier.detail.approving') : t('verifier.detail.approve')}
              </button>
              <button
                onClick={() => handleOpenModal('reject')}
                disabled={isSubmitting}
                className="w-full py-3 font-bold rounded transition disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: 'var(--danger)', color: 'var(--danger-fg)' }}
              >
                {isSubmitting && confirmAction === 'reject' ? t('verifier.detail.rejecting') : t('verifier.detail.reject')}
              </button>
            </div>
          </section>
        </div>
      </div>

      <ConfirmationModal
        isOpen={isModalOpen}
        onClose={() => !isSubmitting && setIsModalOpen(false)}
        onConfirm={executeAction}
        initialDecision={confirmAction || undefined}
        initialNotes={notes}
        evidenceUrl={task.evidenceUrl}
        isSubmitting={isSubmitting}
      />
    </div>
  );
}
