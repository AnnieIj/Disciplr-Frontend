import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { Text } from '../components/Text';
import {
  SortableHeader,
  SortLiveRegion,
  formatSortAnnouncement,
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
import './ValidationHistory.css';

function parseHistorySortKey(value: string | null): HistorySortKey {
  return value && (HISTORY_SORT_KEYS as readonly string[]).includes(value)
    ? (value as HistorySortKey)
    : 'decidedAt';
}

function parseHistorySortDir(value: string | null): TransactionSortDir {
  return value === 'asc' || value === 'desc' ? value : 'desc';
}

export default function ValidationHistory() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const sortKey = parseHistorySortKey(searchParams.get('sort'));
  const sortDir = parseHistorySortDir(searchParams.get('dir'));
  const validationHistory = useVerifierStore((state) => state.validationHistory);
  const historyStatus = useVerifierStore((state) => state.historyStatus);
  const historyError = useVerifierStore((state) => state.historyError);
  const loadHistory = useVerifierStore((state) => state.loadHistory);

  useEffect(() => {
    if (typeof loadHistory === 'function') void loadHistory();
  }, [loadHistory]);
  const [statusFilter, setStatusFilter] = useState<ValidationHistoryStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [milestoneFilter, setMilestoneFilter] = useState('');
  const [pageSize, setPageSize] = useState(() => readValidationHistoryPageSize());
  const [page, setPage] = useState(1);
  const [sortAnnouncement, setSortAnnouncement] = useState('');

  // Calculate the Approve/Reject Ratio
  const total = validationHistory.length;
  const approvedCount = validationHistory.filter((t) => t.status === 'approved').length;
  const rejectedCount = validationHistory.filter((t) => t.status === 'rejected').length;
  const approvalRate = total > 0 ? Math.round((approvedCount / total) * 100) : 0;
  const filteredHistory = useMemo(
    () => filterValidationHistory(validationHistory, { status: statusFilter, query: searchQuery, from: fromDate || undefined, to: toDate || undefined, milestone: milestoneFilter || undefined }),
    [validationHistory, statusFilter, searchQuery, fromDate, toDate, milestoneFilter],
  );
  const sortedHistory = useMemo(
    () => sortHistory(filteredHistory, sortKey, sortDir),
    [filteredHistory, sortKey, sortDir],
  );
  const pagination = useMemo(
    () => paginate(sortedHistory, page, pageSize),
    [sortedHistory, page, pageSize]
  );

  const handleSort = useCallback(
    (key: HistorySortKey, nextDir: TransactionSortDir, label: string) => {
      const next = new URLSearchParams(searchParams);
      next.set('sort', key);
      next.set('dir', nextDir);
      setSearchParams(next, { replace: true });
      setPage(1);
      setSortAnnouncement(formatSortAnnouncement(label, nextDir));
    },
    [searchParams, setSearchParams],
  );

  const updateStatusFilter = (status: ValidationHistoryStatusFilter) => {
    setStatusFilter(status);
    setPage(1);
  };

  const updateSearchQuery = (query: string) => {
    setSearchQuery(query);
    setPage(1);
  };

  const updateFromDate = (value: string) => { setFromDate(value); setPage(1); };
  const updateToDate = (value: string) => { setToDate(value); setPage(1); };
  const updateMilestoneFilter = (value: string) => { setMilestoneFilter(value); setPage(1); };

  const updatePageSize = (size: number) => {
    const nextSize = persistValidationHistoryPageSize(size);
    setPageSize(nextSize);
    setPage(1);
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      <header className="mb-2">
        <button 
          onClick={() => navigate('/verifier')}
          className="history-back-btn mb-2 text-sm font-medium transition"
          style={{ color: 'var(--muted)', background: 'transparent', border: 'none', cursor: 'pointer', padding: 0 }}
        >
          &larr; Back to Dashboard
        </button>
        <Text role="display" as="h1">Validation History</Text>
        <Text role="body" as="p" className="history-muted mt-1">
          A complete log of your past milestone verifications and notes.
        </Text>
      </header>

      {/* Stats / Ratio Banner */}
      <section className="history-stats flex flex-col md:flex-row gap-4 p-6 border rounded-lg shadow-sm">
        <div className="flex-1">
          <Text role="body" as="p" className="history-muted">Total Validated</Text>
          <Text role="display" as="h2">{total}</Text>
        </div>
        <div className="flex-1">
          <Text role="body" as="p" className="history-muted">Approved</Text>
          <Text role="display" as="h2" className="history-stat-approved">{approvedCount}</Text>
        </div>
        <div className="flex-1">
          <Text role="body" as="p" className="history-muted">Rejected</Text>
          <Text role="display" as="h2" className="history-stat-rejected">{rejectedCount}</Text>
        </div>
        <div className="flex-1">
          <Text role="body" as="p" className="history-muted">Approval Rate</Text>
          <Text role="display" as="h2">{approvalRate}%</Text>
        </div>
        {isApiEnabled() && (
          <div className="flex items-center">
            <span
              className="history-chip px-2 py-1 rounded text-xs font-medium"
              data-testid="history-source"
            >
              From API
            </span>
          </div>
        )}
      </section>

      <section
        className="history-filters flex flex-col md:flex-row gap-4 p-4 border rounded-lg"
        aria-label="Validation history filters"
      >
        <label className="flex flex-col gap-1 flex-1">
          <Text role="caption" as="span" className="history-muted">Search vault or owner</Text>
          <input
            aria-label="Search validation history by vault or owner"
            value={searchQuery}
            onChange={(event) => updateSearchQuery(event.target.value)}
            placeholder="Search vault or owner"
            className="history-control"
          />
        </label>

        <label className="flex flex-col gap-1">
          <Text role="caption" as="span" className="history-muted">From</Text>
          <input
            type="date"
            aria-label="Filter validation history from date"
            value={fromDate}
            onChange={(event) => updateFromDate(event.target.value)}
            className="history-control"
          />
        </label>

        <label className="flex flex-col gap-1">
          <Text role="caption" as="span" className="history-muted">To</Text>
          <input
            type="date"
            aria-label="Filter validation history to date"
            value={toDate}
            onChange={(event) => updateToDate(event.target.value)}
            className="history-control"
          />
        </label>

        <label className="flex flex-col gap-1">
          <Text role="caption" as="span" className="history-muted">Milestone</Text>
          <input
            aria-label="Filter validation history by milestone"
            value={milestoneFilter}
            onChange={(event) => updateMilestoneFilter(event.target.value)}
            placeholder="Milestone"
            className="history-control"
          />
        </label>

        <label className="flex flex-col gap-1">
          <Text role="caption" as="span" className="history-muted">Outcome</Text>
          <select
            aria-label="Filter validation history by outcome"
            value={statusFilter}
            onChange={(event) => updateStatusFilter(event.target.value as ValidationHistoryStatusFilter)}
            className="history-control"
          >
            <option value="all">All outcomes</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <Text role="caption" as="span" className="history-muted">Page size</Text>
          <select
            aria-label="Validation history page size"
            value={pageSize}
            onChange={(event) => updatePageSize(Number(event.target.value))}
            className="history-control"
          >
            {VALIDATION_HISTORY_PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>{size} per page</option>
            ))}
          </select>
        </label>

        <div className="flex flex-col gap-1 self-end">
          <Text role="caption" as="span" className="history-muted">&nbsp;</Text>
          <button
            type="button"
            disabled={filteredHistory.length === 0}
            aria-label="Export CSV of filtered validation history"
            onClick={() => downloadCsv(toCsv(filteredHistory), 'validation-history.csv')}
            className="history-export-btn"
          >
            Export CSV
          </button>
        </div>
      </section>

      {/* History Log */}
      <section className="history-table-card border rounded-lg shadow-sm">
        {historyStatus === 'loading' || (historyStatus === 'idle' && total === 0) ? (
          <div className="history-empty p-12 text-center" role="status">
            <Text role="body" as="p">Loading validation history...</Text>
          </div>
        ) : historyStatus === 'error' ? (
          <div className="history-empty p-12 text-center" role="alert">
            <Text role="body" as="h3">Validation history could not be loaded</Text>
            <Text role="body" as="p" className="mt-2">
              {historyError || 'The history service is unavailable right now.'}
            </Text>
            <button
              type="button"
              onClick={() => void loadHistory({ force: true })}
              className="history-export-btn mt-4"
            >
              Retry
            </button>
          </div>
        ) : total === 0 ? (
          <div className="history-empty p-12 text-center">
            <Text role="body" as="h3">No History Found</Text>
            <Text role="body" as="p" className="mt-2">You haven't processed any validations yet.</Text>
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="history-empty p-12 text-center">
            <Text role="body" as="h3">No matching validations</Text>
            <Text role="body" as="p" className="mt-2">
              Adjust the outcome filter or search query to see more results.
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
                      label="Decision Date"
                      announcementLabel="decision date"
                      activeKey={sortKey}
                      dir={sortDir}
                      defaultDir="desc"
                      onSort={handleSort}
                    />
                    <SortableHeader
                      columnKey="vaultName"
                      label="Vault"
                      announcementLabel="vault"
                      activeKey={sortKey}
                      dir={sortDir}
                      defaultDir="asc"
                      onSort={handleSort}
                    />
                    <SortableHeader
                      columnKey="milestone"
                      label="Milestone"
                      announcementLabel="milestone"
                      activeKey={sortKey}
                      dir={sortDir}
                      defaultDir="asc"
                      onSort={handleSort}
                    />
                    <SortableHeader
                      columnKey="status"
                      label="Outcome"
                      announcementLabel="outcome"
                      activeKey={sortKey}
                      dir={sortDir}
                      defaultDir="asc"
                      onSort={handleSort}
                    />
                    <th scope="col" style={{ padding: 8 }}>Notes</th>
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
                          {task.decidedAt ?? task.deadline}
                        </Text>
                        <Text role="body" as="span" className="history-muted text-xs">
                          ID: {task.id}
                        </Text>
                      </td>
                      <td style={{ padding: '12px 8px' }}>
                        <Text role="body" as="div" className="font-semibold">
                          {task.vaultName}
                        </Text>
                        <span className="history-chip text-xs px-2 py-1 rounded font-mono inline-block mt-1 break-all">
                          Owner: {task.owner}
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
                            "{task.notes || 'No notes provided during verification.'}"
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
          aria-label="Validation history pagination"
        >
          <Text role="caption" as="p" className="history-muted">
            Showing {pagination.items.length} of {pagination.totalItems} matching validations.
          </Text>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Go to previous validation history page"
              disabled={pagination.currentPage === 1}
              onClick={() => setPage((current) => current - 1)}
              className="history-page-btn px-3 py-2 rounded text-sm font-medium"
            >
              Previous
            </button>
            <Text role="caption" as="span" aria-live="polite">
              Page {pagination.currentPage} of {pagination.pageCount}
            </Text>
            <button
              type="button"
              aria-label="Go to next validation history page"
              disabled={pagination.currentPage === pagination.pageCount}
              onClick={() => setPage((current) => current + 1)}
              className="history-page-btn px-3 py-2 rounded text-sm font-medium"
            >
              Next
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
