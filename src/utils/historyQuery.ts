/**
 * URL query-state helpers for the Validation History page.
 *
 * Mirrors the design of pendingQuery.ts.
 *
 * Rules:
 *  - parseHistoryQuery: invalid/missing params fall back to defaults silently.
 *  - A `from` date that is after `to` is replaced with the default (empty).
 *  - `page` is clamped to >= 1.
 *  - Default values are omitted from the serialised URL to keep it clean.
 *  - Text search is debounced at the call-site (300 ms) and serialised with
 *    replace: true so typing does not flood the history stack.
 */

import type { ValidationHistoryStatusFilter } from './paginate';

export interface HistoryQueryState {
  status: ValidationHistoryStatusFilter;
  q: string;
  from: string;
  to: string;
  milestone: string;
  page: number;
}

export const DEFAULT_HISTORY_QUERY: HistoryQueryState = {
  status: 'all',
  q: '',
  from: '',
  to: '',
  milestone: '',
  page: 1,
};

const VALID_STATUSES: readonly ValidationHistoryStatusFilter[] = ['all', 'approved', 'rejected'];

function isValidStatus(value: string): value is ValidationHistoryStatusFilter {
  return (VALID_STATUSES as readonly string[]).includes(value);
}

/** Returns true when `date` is a valid ISO-8601 date string (YYYY-MM-DD or datetime). */
function isValidIsoDate(date: string): boolean {
  if (!date) return false;
  const ms = new Date(date).getTime();
  return Number.isFinite(ms);
}

function parsePage(value: string | null): number {
  if (!value) return DEFAULT_HISTORY_QUERY.page;
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n >= 1 ? n : DEFAULT_HISTORY_QUERY.page;
}

/**
 * Parse URLSearchParams (or a raw query string) into HistoryQueryState.
 * Invalid params silently fall back to defaults.
 */
export function parseHistoryQuery(
  searchParams: URLSearchParams | string,
): HistoryQueryState {
  const params =
    typeof searchParams === 'string'
      ? new URLSearchParams(searchParams)
      : searchParams;

  const rawStatus = params.get('status') ?? '';
  const status = isValidStatus(rawStatus) ? rawStatus : DEFAULT_HISTORY_QUERY.status;

  const q = (params.get('q') ?? '').trim();

  const rawFrom = (params.get('from') ?? '').trim();
  const rawTo = (params.get('to') ?? '').trim();

  // Validate both dates; ignore `from` if it is after `to`.
  const fromValid = isValidIsoDate(rawFrom);
  const toValid = isValidIsoDate(rawTo);
  let from = fromValid ? rawFrom : '';
  const to = toValid ? rawTo : '';
  if (from && to && new Date(from) > new Date(to)) {
    from = '';
  }

  const milestone = (params.get('milestone') ?? '').trim();
  const page = parsePage(params.get('page'));

  return { status, q, from, to, milestone, page };
}

/**
 * Serialise HistoryQueryState to URLSearchParams.
 * Omits default / empty values to keep URLs clean.
 */
export function serializeHistoryQuery(state: Partial<HistoryQueryState>): URLSearchParams {
  const params = new URLSearchParams();

  const status = state.status ?? DEFAULT_HISTORY_QUERY.status;
  if (status !== DEFAULT_HISTORY_QUERY.status) {
    params.set('status', status);
  }

  const q = (state.q ?? '').trim();
  if (q) params.set('q', q);

  const from = (state.from ?? '').trim();
  if (from) params.set('from', from);

  const to = (state.to ?? '').trim();
  if (to) params.set('to', to);

  const milestone = (state.milestone ?? '').trim();
  if (milestone) params.set('milestone', milestone);

  const page = state.page ?? DEFAULT_HISTORY_QUERY.page;
  if (page > 1) params.set('page', String(page));

  return params;
}
