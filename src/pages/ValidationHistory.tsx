import { formatDate, formatNumber, formatPercent } from '../utils/format';
import { useLocale, useT } from '../i18n/LocaleContext';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Text } from '../components/Text';
import {
  SortableHeader,
  SortLiveRegion,
} from '../components/SortableHeader';
import { useVerifierStore } from '../Zustand/Store';
import { isApiEnabled } from '../services/api';
import {
  filterValidationHistory,
  paginate,
} from '../utils/paginate';
import type { ValidationHistoryStatusFilter } from '../utils/paginate';
import {
  HISTORY_SORT_KEYS,
  sortHistory,
  type HistorySortKey,
  type TransactionSortDir,
} from '../utils/sortTransactions';
import { downloadCsv, toCsv } from '../utils/csv';
import { StatusChip } from '../components/StatusChip';
import { mapValidationStatusToChipStatus } from '../utils/verifierStatus';
import {
  VALIDATION_HISTORY_PAGE_SIZE_OPTIONS,
  persistValidationHistoryPageSize,
  readValidationHistoryPageSize,
} from '../utils/pageSizePref';
import { parseHistoryQuery, serializeHistoryQuery } from '../utils/historyQuery';
import './ValidationHistory.css';

const DEBOUNCE_MS = 300;

function parseHistorySortKey(value: string | null): HistorySortKey {
  return value && (HISTORY_SORT_KEYS as readonly string[]).includes(value)
    ? (value as HistorySortKey)
    : 'decidedAt';
}

function parseHistorySortDir(value: string | null): TransactionSortDir {
  return value === 'asc' || value === 'desc' ? value : 'desc';
}

export default function ValidationHistory() {
  const t = useT();
  const { locale } = useLocale();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // --- URL-derived filter state ---
  const query = useMemo(() => parseHistoryQuery(searchParams), [searchParams]);
  const sortKey = parseHistorySortKey(searchParams.get('sort'));
  const sortDir = parseHistorySortDir(searchParams.get('dir'));

  // Local state only for the debounced search input display value
  const [searchInput, setSearchInput] = useState(query.q);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep the page-size preference in component state (not URL)
  const [pageSize, setPageSize] = useState(() => readValidationHistoryPageSize());

  const [sortAnnouncement, setSortAnnouncement] = useState('');

  // Store
  const validationHistory = useVerifierStore((state) => state.validationHistory);
  const historyStatus = useVerifierStore((state) => state.historyStatus);
  const historyError = useVerifierStore((state) => state.historyError);
  const loadHistory = useVerifierStore((state) => state.loadHistory);

  useEffect(() => {
    if (typeof loadHistory === 'function') void loadHistory();
  }, [loadHistory]);

  // Sync local search input if URL changes externally (e.g. browser back)
  useEffect(() => {
    setSearchInput(query.q);
  }, [query.q]);

  // --- Derived data ---
  const total = validationHistory.length;
  const approvedCount = validationHistory.filter((t) => t.status === 'approved').length;
  const rejectedCount = validationHistory.filter((t) => t.status === 'rejected').length;
  const approvalRate = total > 0 ? Math.round((approvedCount / total) * 100) : 0;

  const filteredHistory = useMemo(
    () =>
      filterValidationHistory(validationHistory, {
        status: query.status,
        query: query.q,
        from: query.from || undefined,
        to: query.to || undefined,
        milestone: query.milestone || undefined,
      }),
    [validationHistory, query.status, query.q, query.from, query.to, query.milestone],
  );

  const sortedHistory = useMemo(
    () => sortHistory(filteredHistory, sortKey, sortDir),
    [filteredHistory, sortKey, sortDir],
  );

  const pagination = useMemo(
    () => paginate(sortedHistory, query.page, pageSize),
    [sortedHistory, query.page, pageSize],
  );

  // --- URL update helpers ---
  const updateQuery = useCallback(
    (patch: Partial<typeof query>, replace = false) => {
      const next = serializeHistoryQuery({ ...query, ...patch });
      // Preserve sort params from the URL
      const sort = searchParams.get('sort');
      const dir = searchParams.get('dir');
      if (sort) next.set('sort', sort);
      if (dir) next.set('dir', dir);
      setSearchParams(next, { replace });
    },
    [query, searchParams, setSearchParams],
  );

  const handleSort = useCallback(
    (key: HistorySortKey, nextDir: TransactionSortDir, label: string) => {
      const next = new URLSearchParams(searchParams);
      next.set('sort', key);
      next.set('dir', nextDir);
      // Reset page on sort change
      next.delete('page');
      setSearchParams(next, { replace: true });
      setSortAnnouncement(t(nextDir === 'asc' ? 'verifier.history.sortedAscending' : 'verifier.history.sortedDescending', { label: label.toLowerCase() }));
    },
    [searchParams, setSearchParams, t],
  );

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchInput(value);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        updateQuery({ q: value.trim(), page: 1 }, true);
      }, DEBOUNCE_MS);
    },
    [updateQuery],
  );

  const handleStatusChange = (status: ValidationHistoryStatusFilter) => {
    updateQuery({ status, page: 1 });
  };

  const handleFromChange = (from: string) => {
    // Warn inline if from > to — the helper ignores it on parse, we show a hint
    updateQuery({ from, page: 1 });
  };

  const handleToChange = (to: string) => {
    updateQuery({ to, page: 1 });
  };

  const handleMilestoneChange = (milestone: string) => {
    updateQuery({ milestone, page: 1 });
  };

  const handlePageChange = (page: number) => {
    updateQuery({ page });
  };

  const updatePageSize = (size: number) => {
    const nextSize = persistValidationHistoryPageSize(size);
    setPageSize(nextSize);
    updateQuery({ page: 1 });
  };

  // Show inline hint when from > to
  const fromAfterToHint =
    query.from &&
    query.to &&
    new Date(query.from) > new Date(query.to)
      ? '"From" date is after "To" — it has been ignored.'
      : null;

  // CSV filename reflects active status filter
  const csvFilename =
    query.status === 'all'
      ? 'validation-history.csv'
      : `validation-history-${query.status}.csv`;

  return (
    <div className="flex flex-col gap-6 p-6">
      <header className="mb-2">
        <button
          onClick={() => navigate('/verifier')}
          className="history-back-btn mb-2 text-sm font-medium transition"
          style={{ color: 'var(--muted)', background: 'transparent', border: 'none', cursor: 'pointer', padding: 0 }}
        >
          {t('verifier.history.back')}
        </button>
        <Text role="display" as="h1">{t('verifier.history.title')}</Text>
        <Text role="body" as="p" className="history-muted mt-1">
          {t('verifier.history.intro')}
        </Text>
      </header>

      {/* Stats / Ratio Banner */}
      <section className="history-stats flex flex-col md:flex-row gap-4 p-6 border rounded-lg shadow-sm">
        <div className="flex-1">
          <Text role="body" as="p" className="history-muted">{t('verifier.history.total')}</Text>
          <Text role="display" as="h2">{formatNumber(total, undefined, locale)}</Text>
        </div>
        <div className="flex-1">
          <Text role="body" as="p" className="history-muted">{t('verifier.history.approved')}</Text>
          <Text role="display" as="h2" className="history-stat-approved">{formatNumber(approvedCount, undefined, locale)}</Text>
        </div>
        <div className="flex-1">
          <Text role="body" as="p" className="history-muted">{t('verifier.history.rejected')}</Text>
          <Text role="display" as="h2" className="history-stat-rejected">{formatNumber(rejectedCount, undefined, locale)}</Text>
        </div>
        <div className="flex-1">
          <Text role="body" as="p" className="history-muted">{t('verifier.history.rate')}</Text>
          <Text role="display" as="h2">{formatPercent(approvalRate, 0, locale)}</Text>
        </div>
        {isApiEnabled() && (
          <div className="flex items-center">
            <span
              className="history-chip px-2 py-1 rounded text-xs font-medium"
              data-testid="history-source"
            >
              {t('verifier.history.source')}
            </span>
          </div>
        )}
      </section>

      <section
        className="history-filters flex flex-col md:flex-row gap-4 p-4 border rounded-lg"
        aria-label={t('verifier.history.filters')}
      >
        <label className="flex flex-col gap-1 flex-1">
          <Text role="caption" as="span" className="history-muted">{t('verifier.history.search')}</Text>
          <input
            aria-label={t('verifier.history.searchLabel')}
            placeholder={t('verifier.history.search')}
            value={searchInput}
            onChange={(event) => handleSearchChange(event.target.value)}
            className="history-control"
          />
        </label>

        <label className="flex flex-col gap-1">
          <Text role="caption" as="span" className="history-muted">{t('verifier.history.from')}</Text>
          <input
            type="date"
            aria-label={t('verifier.history.fromLabel')}
            value={query.from}
            onChange={(event) => handleFromChange(event.target.value)}
            className="history-control"
          />
        </label>

        <div className="flex flex-col gap-1">
          <label className="flex flex-col gap-1">
            <Text role="caption" as="span" className="history-muted">To</Text>
            <input
              type="date"
              aria-label="Filter validation history to date"
              value={query.to}
              onChange={(event) => handleToChange(event.target.value)}
              className="history-control"
            />
          </label>
          {fromAfterToHint && (
            <Text role="caption" as="span" style={{ color: 'var(--warning)', fontSize: '0.75rem' }}>
              {fromAfterToHint}
            </Text>
          )}
        </div>

        <label className="flex flex-col gap-1">
          <Text role="caption" as="span" className="history-muted">{t('verifier.history.milestone')}</Text>
          <input
            aria-label={t('verifier.history.milestoneLabel')}
            placeholder={t('verifier.history.milestone')}
            value={query.milestone}
            onChange={(event) => handleMilestoneChange(event.target.value)}
            className="history-control"
          />
        </label>

        <label className="flex flex-col gap-1">
          <Text role="caption" as="span" className="history-muted">{t('verifier.history.outcome')}</Text>
          <select
            aria-label={t('verifier.history.outcomeLabel')}
            value={query.status}
            onChange={(event) => handleStatusChange(event.target.value as ValidationHistoryStatusFilter)}
            className="history-control"
          >
            <option value="all">{t('verifier.history.allOutcomes')}</option>
            <option value="approved">{t('verifier.history.approved')}</option>
            <option value="rejected">{t('verifier.history.rejected')}</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <Text role="caption" as="span" className="history-muted">{t('verifier.history.pageSize')}</Text>
          <select
            aria-label={t('verifier.history.pageSizeLabel')}
            value={pageSize}
            onChange={(event) => updatePageSize(Number(event.target.value))}
            className="history-control"
          >
            {VALIDATION_HISTORY_PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>{t('verifier.history.perPage', { count: size })}</option>
            ))}
          </select>
        </label>

        <div className="flex flex-col gap-1 self-end">
          <Text role="caption" as="span" className="history-muted">&nbsp;</Text>
          <button
            type="button"
            disabled={filteredHistory.length === 0}
            aria-label={t('verifier.history.exportLabel')}
            onClick={() => downloadCsv(toCsv(filteredHistory), csvFilename)}
            className="history-export-btn"
          >
            {t('verifier.history.export')}
          </button>
        </div>
      </section>

      {/* History Log */}
      <section className="history-table-card border rounded-lg shadow-sm">
        {historyStatus === 'loading' || (historyStatus === 'idle' && total === 0) ? (
          <div className="history-empty p-12 text-center" role="status">
            <Text role="body" as="p">{t('verifier.history.loading')}</Text>
          </div>
        ) : historyStatus === 'error' ? (
          <div className="history-empty p-12 text-center" role="alert">
            <Text role="body" as="h3">{t('verifier.history.loadFailed')}</Text>
            <Text role="body" as="p" className="mt-2">
              {historyError || t('verifier.history.unavailable')}
            </Text>
            <button
              type="button"
              onClick={() => void loadHistory({ force: true })}
              className="history-export-btn mt-4"
            >
              {t('verifier.history.retry')}
            </button>
          </div>
        ) : total === 0 ? (
          <div className="history-empty p-12 text-center">
            <Text role="body" as="h3">{t('verifier.history.empty')}</Text>
            <Text role="body" as="p" className="mt-2">{t('verifier.history.noHistory')}</Text>
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="history-empty p-12 text-center">
            <Text role="body" as="h3">{t('verifier.history.noMatches')}</Text>
            <Text role="body" as="p" className="mt-2">
              {t('verifier.history.adjustFilters')}
            </Text>
          </div>
        ) : (
          <>
            <SortLiveRegion message={sortAnnouncement} />
            <div className="history-table overflow-x-auto">
              <table className="w-full border-collapse" style={{ minWidth: 720 }}>
                <thead>
                  <tr className="border-b text-left text-sm history-muted">
                    <SortableHeader
                      columnKey="decidedAt"
                      label={t('verifier.history.decisionDate')}
                      announcementLabel={t('verifier.history.decisionDateAnnouncement')}
                      activeKey={sortKey}
                      dir={sortDir}
                      defaultDir="desc"
                      onSort={handleSort}
                    />
                    <SortableHeader
                      columnKey="vaultName"
                      label={t('verifier.history.vault')}
                      announcementLabel={t('verifier.history.vaultAnnouncement')}
                      activeKey={sortKey}
                      dir={sortDir}
                      defaultDir="asc"
                      onSort={handleSort}
                    />
                    <SortableHeader
                      columnKey="milestone"
                      label={t('verifier.history.milestone')}
                      announcementLabel={t('verifier.history.milestoneAnnouncement')}
                      activeKey={sortKey}
                      dir={sortDir}
                      defaultDir="asc"
                      onSort={handleSort}
                    />
                    <SortableHeader
                      columnKey="status"
                      label={t('verifier.history.outcome')}
                      announcementLabel={t('verifier.history.outcomeAnnouncement')}
                      activeKey={sortKey}
                      dir={sortDir}
                      defaultDir="asc"
                      onSort={handleSort}
                    />
                    <th scope="col" style={{ padding: 8 }}>{t('verifier.history.notes')}</th>
                  </tr>
                </thead>
                <tbody>
                  {pagination.items.map((task) => (
                    <tr
                      key={task.id}
                      className="history-row border-b last:border-b-0 transition align-top"
                    >
                      <td style={{ padding: '12px 8px', whiteSpace: 'nowrap' }}>
                        <Text role="body" as="div" className="text-sm">
                          {formatDate(task.decidedAt ?? task.deadline, undefined, locale)}
                        </Text>
                        <Text role="body" as="span" className="history-muted text-xs">
                          {t('verifier.history.id', { id: task.id })}
                        </Text>
                      </td>
                      <td style={{ padding: '12px 8px' }}>
                        <Text role="body" as="div" className="font-semibold">
                          {task.vaultName}
                        </Text>
                        <span className="history-chip text-xs px-2 py-1 rounded font-mono inline-block mt-1 break-all">
                          {t('verifier.history.owner', { owner: task.owner })}
                        </span>
                      </td>
                      <td style={{ padding: '12px 8px' }}>
                        <Text role="body" as="span" className="text-sm font-medium">
                          {task.milestone}
                        </Text>
                      </td>
                      <td style={{ padding: '12px 8px' }}>
                        <StatusChip
                          status={mapValidationStatusToChipStatus(task.status)}
                          className="uppercase"
                          size="sm"
                        />
                      </td>
                      <td style={{ padding: '12px 8px' }}>
                        <div className="history-notes p-3 rounded border text-sm">
                          <Text role="body" as="p" className="italic">
                            "{task.notes || t('verifier.history.noNotes')}"
                          </Text>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {total > 0 && filteredHistory.length > 0 && (
        <nav
          className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between"
          aria-label={t('verifier.history.pagination')}
        >
          <Text role="caption" as="p" className="history-muted">
            {t('verifier.history.showing', { shown: pagination.items.length, count: pagination.totalItems })}
          </Text>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label={t('verifier.history.previousLabel')}
              disabled={pagination.currentPage === 1}
              onClick={() => handlePageChange(pagination.currentPage - 1)}
              className="history-page-btn px-3 py-2 rounded text-sm font-medium"
            >
              {t('verifier.history.previous')}
            </button>
            <Text role="caption" as="span" aria-live="polite">
              {t('verifier.history.page', { page: pagination.currentPage, total: pagination.pageCount })}
            </Text>
            <button
              type="button"
              aria-label={t('verifier.history.nextLabel')}
              disabled={pagination.currentPage === pagination.pageCount}
              onClick={() => handlePageChange(pagination.currentPage + 1)}
              className="history-page-btn px-3 py-2 rounded text-sm font-medium"
            >
              {t('verifier.history.next')}
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
