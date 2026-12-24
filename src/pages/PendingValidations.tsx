import { formatVerifierAmount } from '../utils/verifierFormat';
import { formatDate } from '../utils/format';
import { useLocale, useT } from '../i18n/LocaleContext';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BatchActionBar } from '../components/BatchActionBar';
import { CountdownDeadline } from '../components/CountdownDeadline';
import { Text } from '../components/Text';
import { VerifierMetricsBar } from '../components/VerifierMetricsBar';
import { computeVerifierMetrics, CRITICAL_DAYS_THRESHOLD } from '../utils/verifierMetrics';
import { getDecisionUndoMs, useVerifierStore, type ValidationDecisionOutcome } from '../Zustand/Store';
import { useOnRecovered } from '../hooks/useOnRecovered';
import { StatusChip } from '../components/StatusChip';
import { Skeleton } from '../components/Skeleton';
import { filterPending } from '../utils/filterPending';
import { sortPending, type PendingSortKey, type SortDirection } from '../utils/sortPending';
import {
  parsePendingQuery,
  serializePendingQuery,
  type PendingQueryState,
} from '../utils/pendingQuery';
import { daysRemaining } from '../utils/dashboard';
import { downloadCsv, toCsv } from '../utils/csv';
import { useCurrentTime } from '../hooks/useCurrentTime';
import { useApprovalStatus } from '../hooks/useApprovalStatus';
import { MAX_BATCH_NOTES_LENGTH } from '../utils/batchNotes';

/**
 * Invariants enforced by this page:
 * - Selection only ever contains ids that currently exist in `pendingValidations`.
 * - Batch actions are idempotent: ids that no longer exist are dropped before dispatch,
 *   and a submission is ignored while another batch action is in flight.
 * - Filter changes reset selection so stale ids can never be acted upon.
 * - The confirm handler is the single authorization gate for batch decisions; it
 *   validates the decision, the notes payload, and the current selection snapshot.
 */
const MAX_NOTES_LENGTH = MAX_BATCH_NOTES_LENGTH;

type BatchDecision = 'approve' | 'reject';

/** Subtle countdown for decisions still inside their undo window. */
function PendingDecisionBanner() {
  const t = useT();
  const pendingDecisions = useVerifierStore((state) => state.pendingDecisions);
  const tick = useCurrentTime(500);
  const pending = Object.values(pendingDecisions ?? {});
  if (pending.length === 0) return null;
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-1">
      {pending.map((entry) => {
        const seconds = Math.max(0, Math.ceil((entry.submitAt - tick) / 1000));
        return (
          <Text key={entry.id} role="body" as="p" className="text-sm" style={{ color: 'var(--muted)' }}>
            {t(entry.decision === 'approve' ? 'verifier.queue.approvedCountdown' : 'verifier.queue.rejectedCountdown', { count: entry.taskIds.length, seconds })}
            {entry.paused ? t('verifier.queue.paused') : ''}
          </Text>
        );
      })}
    </div>
  );
}

export default function PendingValidations() {
  const t = useT();
  const { locale } = useLocale();
  const navigate = useNavigate();
  const pendingValidations = useVerifierStore((state) => state.pendingValidations);
  const validationHistory = useVerifierStore((state) => state.validationHistory);
  const queueStatus = useVerifierStore((state) => state.queueStatus) ?? 'ready';
  const queueError = useVerifierStore((state) => state.queueError) ?? null;
  const batchApprove = useVerifierStore((state) => state.batchApprove);
  const batchReject = useVerifierStore((state) => state.batchReject);
  const loadQueue = useVerifierStore((state) => state.loadQueue);
  const flushDecisions = useVerifierStore((state) => state.flushDecisions);
  const bulkProgress = useVerifierStore((state) => state.bulkProgress);
  const now = useCurrentTime();

  // Build a human-readable summary once a bulk submission finishes.
  const [batchSummary, setBatchSummary] = useState<string | null>(null);

  // Flush any decision still in its undo window when the tab goes away.
  useEffect(() => {
    const flush = () => { void flushDecisions?.(); };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [flushDecisions]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  useOnRecovered(() => {
    void loadQueue({ force: true });
  });

  // Queue-at-a-glance metrics for the strip above the table.
  const metrics = useMemo(
    () => computeVerifierMetrics(pendingValidations, validationHistory, now),
    [pendingValidations, validationHistory, now],
  );

  // Filter and sort state synced with URL search params
  const [searchParams, setSearchParams] = useSearchParams();
  const queryState = useMemo(() => parsePendingQuery(searchParams), [searchParams]);
  const { q: searchQuery, milestone: selectedMilestone, sort: sortKey, dir: sortDir } = queryState;

  const updateQueryParams = useCallback(
    (updates: Partial<PendingQueryState>, replace = false) => {
      const nextState = { ...queryState, ...updates };
      const nextParams = serializePendingQuery(nextState);
      setSearchParams(nextParams, { replace });
    },
    [queryState, setSearchParams],
  );

  // Multi-select state for batch actions.
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const isQueueLoading = queueStatus === 'idle' || queueStatus === 'loading';
  const selectAllRef = useRef<HTMLInputElement>(null);
  const submitLockRef = useRef(false);

  // Get unique milestones from all pending validations
  const availableMilestones = useMemo(() => {
    const milestones = new Set(pendingValidations.map((t) => t.milestone));
    return Array.from(milestones).sort();
  }, [pendingValidations]);

  // Apply filters first, then sort
  const filteredValidations = useMemo(() => {
    return filterPending(pendingValidations, {
      query: searchQuery,
      milestone: selectedMilestone,
    });
  }, [pendingValidations, searchQuery, selectedMilestone]);

  const sortedValidations = useMemo(
    () => sortPending(filteredValidations, sortKey, sortDir),
    [filteredValidations, sortDir, sortKey],
  );

  // Keep selection in sync with the queue and reset it when the active filters change.
  const prevFiltersRef = useRef({ searchQuery, selectedMilestone });
  useEffect(() => {
    const filtersChanged =
      prevFiltersRef.current.searchQuery !== searchQuery ||
      prevFiltersRef.current.selectedMilestone !== selectedMilestone;
    prevFiltersRef.current = { searchQuery, selectedMilestone };

    if (filtersChanged) {
      setSelectedIds([]);
      return;
    }

    // Drop ids that no longer exist in the queue (stale selection after
    // concurrent updates, batch completion, or external store mutations).
    setSelectedIds((prev) => {
      const next = prev.filter((id) => pendingValidations.some((t) => t.id === id));
      return next.length === prev.length ? prev : next;
    });
  }, [pendingValidations, searchQuery, selectedMilestone]);

  const allIds = sortedValidations.map((t) => t.id);
  const allSelected = allIds.length > 0 && allIds.every((id) => selectedIds.includes(id));
  const someSelected = selectedIds.length > 0 && !allSelected;

  // Selection must never reference ids outside the current queue. This is a
  // defense-in-depth check in case a caller mutates the store between renders.
  const validSelectedIds = useMemo(() => {
    const queueIds = new Set(pendingValidations.map((t) => t.id));
    return selectedIds.filter((id) => queueIds.has(id));
  }, [pendingValidations, selectedIds]);

  // Native checkboxes expose "indeterminate" only via the DOM property.
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  const toggleOne = (id: string) => {
    if (!pendingValidations.some((t) => t.id === id)) {
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleAll = () => {
    setSelectedIds(allSelected ? [] : allIds);
  };

  const handleConfirm = useCallback(
    (decision: BatchDecision, notes: string): boolean | Promise<boolean> => {
      // Guard against duplicate/concurrent submissions from rapid clicks or
      // double-fired modal events. The ref is synchronous so it closes the
      // race window that state-based guards leave open.
      if (submitLockRef.current) return false;

      if (decision !== 'approve' && decision !== 'reject') {
        setActionError(t('verifier.queue.unsupported'));
        return false;
      }

      const trimmedNotes = typeof notes === 'string' ? notes.trim() : '';
      if (trimmedNotes.length > MAX_NOTES_LENGTH) {
        setActionError(t('verifier.notesLimit', { count: MAX_NOTES_LENGTH }));
        return false;
      }

      // Snapshot and re-validate against the live queue so ids removed by a
      // concurrent update cannot be approved/rejected.
      const queueIds = new Set(pendingValidations.map((t) => t.id));
      const targetIds = validSelectedIds.filter((id) => queueIds.has(id));
      if (targetIds.length === 0) {
        setActionError(t('verifier.queue.noneSelected'));
        setSelectedIds([]);
        return false;
      }

      submitLockRef.current = true;
      setIsSubmitting(true);
      setActionError(null);

      const finish = () => {
        submitLockRef.current = false;
        setIsSubmitting(false);
      };
      const reportError = (err: unknown) => {
        const message =
          err instanceof Error && err.message.trim()
            ? err.message
            : t('verifier.queue.failed');
        setActionError(message);
      };

      try {
        // The store applies the batch optimistically and holds submission
        // for the undo window (toast with Undo), so close the modal now
        // instead of blocking on the submission promise. Failures after
        // the window roll tasks back to the queue with an error toast.
        const result =
          decision === 'approve'
            ? batchApprove(targetIds, trimmedNotes)
            : batchReject(targetIds, trimmedNotes);

        if (result && typeof (result as Promise<ValidationDecisionOutcome[]>).then === 'function' && getDecisionUndoMs() <= 0) {
          // Undo window disabled: submission is immediate, so report
          // per-item failures inline and keep failed tasks selected.
          return (result as Promise<ValidationDecisionOutcome[]>)
            .then((outcomes) => {
              const failures = outcomes.filter((outcome) => !outcome.ok);
              const successes = outcomes.filter((outcome) => outcome.ok);
              if (failures.length === 0) {
                setBatchSummary(
                  `${successes.length} ${decision === 'approve' ? 'approved' : 'rejected'}`,
                );
                setSelectedIds([]);
                return true;
              }
              setBatchSummary(
                `${successes.length} ${decision === 'approve' ? 'approved' : 'rejected'}, ${failures.length} failed`,
              );
              setActionError(
                failures
                  .map((outcome) => t(decision === 'approve' ? 'verifier.queue.approveFailed' : 'verifier.queue.rejectFailed', { id: outcome.id, error: outcome.error ?? t('verifier.queue.unknownError') }))
                  .join('; '),
              );
              // Keep exactly the failing rows selected so the user can retry
              // them; succeeded rows are deselected.
              setSelectedIds(failures.map((outcome) => outcome.id));
              return false;
            })
            .catch((err) => {
              reportError(err);
              return false;
            })
            .finally(finish);
        }
        if (result && typeof (result as Promise<ValidationDecisionOutcome[]>).then === 'function') {
          (result as Promise<ValidationDecisionOutcome[]>).catch(reportError);
        }
        setSelectedIds([]);
        finish();
        return true;
      } catch (err) {
        reportError(err);
        finish();
        return false;
      }
    },
    [batchApprove, batchReject, pendingValidations, validSelectedIds, t],
  );

  const sortLabel = sortDir === 'asc' ? t('verifier.queue.ascending') : t('verifier.queue.descending');
  const handleHeaderSort = (key: PendingSortKey) => {
    if (sortKey === key) {
      updateQueryParams({ dir: sortDir === 'asc' ? 'desc' : 'asc' }, false);
    } else {
      updateQueryParams({ sort: key, dir: 'asc' }, false);
    }
  };

  return (
    <div className="flex flex-col gap-6 p-6 min-w-0 max-w-full">
      <header className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-2">
        <div>
          <button
            onClick={() => navigate('/verifier')}
            className="mb-2 text-sm font-medium transition"
            style={{ color: 'var(--muted)', background: 'transparent', border: 'none', cursor: 'pointer', padding: 0 }}
          >
            {t('verifier.queue.back')}
          </button>
          <Text role="display" as="h1">{t('verifier.queue.title')}</Text>
          <Text role="body" as="p" className="mt-1" style={{ color: 'var(--muted)' }}>
            {t('verifier.queue.intro')}
          </Text>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={() => navigate('/verifier/history')}
            className="self-start px-4 py-2 border rounded text-sm font-medium transition"
            style={{ borderColor: 'var(--border)', color: 'var(--text)', background: 'var(--bg)' }}
          >
            {t('verifier.queue.history')}
          </button>
          <label className="flex flex-col gap-1 text-sm font-medium" style={{ color: 'var(--text)' }}>
            {t('verifier.queue.sort')}
            <select
              aria-label={t('verifier.queue.sort')}
              value={sortKey}
              onChange={(event) =>
                updateQueryParams({ sort: event.target.value as PendingSortKey }, false)
              }
              className="px-3 py-2 border rounded text-sm"
              style={{ borderColor: 'var(--border)', background: 'var(--bg)', color: 'var(--text)' }}
            >
              <option value="deadline">{t('verifier.queue.deadline')}</option>
              <option value="amount">{t('verifier.queue.amount')}</option>
              <option value="vaultName">{t('verifier.queue.vaultName')}</option>
            </select>
          </label>
          <button
            onClick={() =>
              updateQueryParams({ dir: sortDir === 'asc' ? 'desc' : 'asc' }, false)
            }
            className="self-end px-4 py-2 border rounded text-sm font-medium transition"
            style={{ borderColor: 'var(--border)', color: 'var(--text)', background: 'var(--bg)' }}
          >
            {t('verifier.queue.sortDirection', { direction: sortLabel })}
          </button>
        </div>
      </header>

      <VerifierMetricsBar metrics={metrics} />

      <PendingDecisionBanner />

      <section
        aria-label={t('verifier.queue.filters')}
        className="grid gap-4 md:grid-cols-[1fr_1fr_auto] items-end"
      >
        <label className="flex flex-col gap-1 text-sm font-medium" style={{ color: 'var(--text)' }}>
          {t('verifier.queue.search')}
          <input
            type="search"
            aria-label={t('verifier.queue.search')}
            value={searchQuery}
            onChange={(event) => updateQueryParams({ q: event.target.value }, true)}
            className="px-3 py-2 border rounded"
            placeholder={t('verifier.queue.searchPlaceholder')}
            style={{ borderColor: 'var(--border)', background: 'var(--bg)', color: 'var(--text)' }}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium" style={{ color: 'var(--text)' }}>
          {t('verifier.queue.milestoneFilter')}
          <select
            aria-label={t('verifier.queue.milestoneFilter')}
            value={selectedMilestone}
            onChange={(event) => updateQueryParams({ milestone: event.target.value }, true)}
            className="px-3 py-2 border rounded"
            style={{ borderColor: 'var(--border)', background: 'var(--bg)', color: 'var(--text)' }}
          >
            <option value="">{t('verifier.queue.allMilestones')}</option>
            {availableMilestones.map((milestone) => (
              <option key={milestone} value={milestone}>
                {milestone}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-1 self-end">
          <button
            type="button"
            aria-label={t('verifier.queue.exportLabel')}
            disabled={sortedValidations.length === 0}
            onClick={() => downloadCsv(toCsv(sortedValidations), 'pending-validations.csv')}
            className="disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              background: 'var(--bg)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              padding: '0.65rem 0.75rem',
              cursor: sortedValidations.length === 0 ? 'not-allowed' : 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {t('verifier.queue.export')}
          </button>
        </div>
      </section>

      {queueStatus === 'error' && queueError && (
        <div
          role="alert"
          className="p-4 rounded-lg flex flex-wrap items-center justify-between gap-3 text-sm font-medium"
          style={{
            background: 'var(--danger-transparent, rgba(239, 68, 68, 0.1))',
            color: 'var(--danger, #ef4444)',
            border: '1px solid var(--danger, #ef4444)',
          }}
        >
          <span>{queueError}</span>
          <button
            type="button"
            onClick={() => {
              void loadQueue({ force: true });
            }}
            className="px-3 py-1.5 rounded text-sm font-medium transition cursor-pointer"
            style={{
              background: 'var(--danger, #ef4444)',
              color: 'var(--danger-fg)',
              border: 'none',
            }}
          >
            {t('verifier.queue.retry')}
          </button>
        </div>
      )}

      <section className="border rounded-lg shadow-sm overflow-x-auto max-w-full relative" style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}>
        {isQueueLoading && pendingValidations.length === 0 ? (
          <div className="p-6 flex flex-col gap-4" aria-label={t('verifier.queue.loading')}>
            <Skeleton height={40} width="100%" ariaLabel={t('verifier.queue.loadingHeader')} />
            <Skeleton height={56} width="100%" ariaLabel={t('verifier.queue.loadingRow1')} />
            <Skeleton height={56} width="100%" ariaLabel={t('verifier.queue.loadingRow2')} />
            <Skeleton height={56} width="100%" ariaLabel={t('verifier.queue.loadingRow3')} />
          </div>
        ) : sortedValidations.length === 0 ? (
          pendingValidations.length === 0 ? (
            queueStatus === 'ready' ? (
              <div className="p-12 text-center" style={{ color: 'var(--muted)' }}>
                <Text role="body" as="h3">{t('verifier.queue.caughtUp')}</Text>
                <Text role="body" as="p" className="mt-2">{t('verifier.queue.empty')}</Text>
              </div>
            ) : null
          ) : (
            <div className="p-12 text-center" style={{ color: 'var(--muted)' }}>
              <Text role="body" as="h3">{t('verifier.queue.noResults')}</Text>
              <Text role="body" as="p" className="mt-2">
                {t('verifier.queue.adjustFilters')}
              </Text>
            </div>
          )
        ) : (
          <table className="w-full text-left border-collapse" aria-label={t('verifier.queue.title')}>
            <thead>
              <tr className="border-b" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
                <th scope="col" className="p-4 w-12">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    aria-label={t('verifier.queue.selectAll')}
                    checked={allSelected}
                    onChange={toggleAll}
                    className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
                  />
                </th>
                <SortableHeader
                  label={t('verifier.queue.vaultMilestone')}
                  fieldKey="vaultName"
                  currentSortKey={sortKey}
                  currentSortDir={sortDir}
                  onSort={handleHeaderSort}
                />
                <th scope="col" className="p-4 font-medium text-sm" style={{ color: 'var(--muted)' }}>{t('verifier.queue.owner')}</th>
                <SortableHeader
                  label={t('verifier.queue.stake')}
                  fieldKey="amount"
                  currentSortKey={sortKey}
                  currentSortDir={sortDir}
                  onSort={handleHeaderSort}
                />
                <SortableHeader
                  label={t('verifier.queue.deadline')}
                  fieldKey="deadline"
                  currentSortKey={sortKey}
                  currentSortDir={sortDir}
                  onSort={handleHeaderSort}
                />
                <th scope="col" className="p-4 font-medium text-sm text-right" style={{ color: 'var(--muted)' }}>{t('verifier.queue.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {sortedValidations.map((task) => {
                const checked = selectedIds.includes(task.id);
                const remaining = daysRemaining(task.deadline, now);
                return (
                  <tr
                    key={task.id}
                    className="border-b transition"
                    style={{ borderColor: 'var(--border)', background: checked ? 'var(--accent-transparent)' : undefined }}
                  >
                    <td className="p-4">
                      <input
                        type="checkbox"
                        aria-label={t('verifier.queue.select', { name: `${task.vaultName} – ${task.milestone}` })}
                        checked={checked}
                        onChange={() => toggleOne(task.id)}
                        className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
                      />
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Text role="body" as="p" className="font-semibold" style={{ color: 'var(--text)' }}>{task.vaultName}</Text>
                        <StatusChip status="pending_validation" size="sm" />
                        <ApprovalStatusChip vaultId={task.vaultId} milestoneId={task.milestoneId} />
                      </div>
                      <Text role="body" as="p" className="text-sm mt-1" style={{ color: 'var(--muted)' }}>{task.milestone}</Text>
                    </td>
                    <td className="p-4">
                      <span className="text-xs px-2 py-1 rounded font-mono" style={{ background: 'var(--surface-raised)', color: 'var(--text)' }}>
                        {task.owner}
                      </span>
                    </td>
                    <td className="p-4">
                      <Text role="body" as="p" className="font-medium" style={{ color: 'var(--text)' }}>{formatVerifierAmount(task.amount, locale)}</Text>
                    </td>
                    <td className="p-4">
                      <div className="flex flex-col">
                        <Text role="body" as="p" className="text-sm">{formatDate(task.deadline, undefined, locale)}</Text>
                        <span className="text-sm font-medium" style={{ color: remaining <= CRITICAL_DAYS_THRESHOLD ? 'var(--danger-text)' : 'var(--success-text)' }}>
                          {t('verifier.daysLeft', { count: remaining })}
                        </span>
                        {remaining <= CRITICAL_DAYS_THRESHOLD && (
                          <span className="sr-only">{t('verifier.queue.urgent')}</span>
                        )}
                        <CountdownDeadline deadline={task.deadline} />
                      </div>
                    </td>
                    <td className="p-4 text-right">
                      <button
                        onClick={() => navigate(`/verifier/queue/${task.id}`)}
                        className="px-4 py-2 rounded transition text-sm font-medium"
                        style={{ background: 'var(--accent-transparent)', color: 'var(--accent)' }}
                      >
                        {t('verifier.queue.review')}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <BatchActionBar
        selectedCount={validSelectedIds.length}
        onApprove={(notes) => handleConfirm('approve', notes)}
        onReject={(notes) => handleConfirm('reject', notes)}
        isSubmitting={isSubmitting}
        disabled={isSubmitting}
        progress={bulkProgress}
        summary={batchSummary}
        error={actionError}
      />
    </div>
  );
}

function ApprovalStatusChip({
  vaultId,
  milestoneId,
}: {
  vaultId?: string;
  milestoneId?: string;
}) {
  const t = useT();
  const { status } = useApprovalStatus(vaultId, milestoneId);
  if (!status || status.approvalThreshold <= 1) return null;
  return (
    <span
      data-testid="approval-status-chip"
      className="text-xs px-2 py-1 rounded font-medium"
      style={{ background: 'var(--accent-transparent)', color: 'var(--accent)' }}
    >
      {t('verifier.detail.approvalCount', { approved: status.approvedCount, required: status.approvalThreshold })}
    </span>
  );
}

interface SortableHeaderProps {
  label: string;
  fieldKey: PendingSortKey;
  currentSortKey: PendingSortKey;
  currentSortDir: SortDirection;
  onSort: (key: PendingSortKey) => void;
}

function SortableHeader({
  label,
  fieldKey,
  currentSortKey,
  currentSortDir,
  onSort,
}: SortableHeaderProps) {
  const t = useT();
  const active = currentSortKey === fieldKey;
  const ariaSort = active
    ? currentSortDir === 'asc'
      ? 'ascending'
      : 'descending'
    : undefined;

  return (
    <th
      scope="col"
      className="p-4 font-medium text-sm"
      style={{ color: 'var(--muted)' }}
      aria-sort={ariaSort}
    >
      <button
        type="button"
        onClick={() => onSort(fieldKey)}
        className="flex items-center gap-1.5 font-medium text-sm text-left transition hover:opacity-80 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] rounded"
        style={{ color: 'var(--muted)', background: 'transparent', border: 'none', padding: 0 }}
        aria-label={t('verifier.queue.sortColumn', { label })}
      >
        <span>{label}</span>
        <span aria-hidden="true" className="text-xs">
          {active ? (currentSortDir === 'asc' ? '↑' : '↓') : '↕'}
        </span>
      </button>
    </th>
  );
}

