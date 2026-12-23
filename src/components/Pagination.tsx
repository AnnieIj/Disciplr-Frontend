import { Text } from './Text';

export interface PaginationProps {
  page: number;
  pageCount: number;
  total: number;
  /** Noun used in accessible labels, e.g. "vaults". */
  label?: string;
  onPageChange: (page: number) => void;
}

/**
 * Previous/next pagination bar driven by externally supplied totals, so it
 * works identically for server-reported totals and client-side page counts.
 */
export function Pagination({
  page,
  pageCount,
  total,
  label = 'results',
  onPageChange,
}: PaginationProps) {
  if (pageCount <= 1) return null;

  return (
    <nav
      className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between"
      aria-label={`${label} pagination`}
    >
      <Text role="caption" as="p" style={{ color: 'var(--muted)' }}>
        {total} {label} found.
      </Text>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={`Go to previous ${label} page`}
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="px-3 py-2 rounded text-sm font-medium"
          style={{
            border: '1px solid var(--border)',
            color: 'var(--text)',
            background: 'var(--surface)',
            opacity: page <= 1 ? 0.5 : 1,
            cursor: page <= 1 ? 'default' : 'pointer',
          }}
        >
          Previous
        </button>
        <Text role="caption" as="span" aria-live="polite">
          Page {page} of {pageCount}
        </Text>
        <button
          type="button"
          aria-label={`Go to next ${label} page`}
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
          className="px-3 py-2 rounded text-sm font-medium"
          style={{
            border: '1px solid var(--border)',
            color: 'var(--text)',
            background: 'var(--surface)',
            opacity: page >= pageCount ? 0.5 : 1,
            cursor: page >= pageCount ? 'default' : 'pointer',
          }}
        >
          Next
        </button>
      </div>
    </nav>
  );
}
