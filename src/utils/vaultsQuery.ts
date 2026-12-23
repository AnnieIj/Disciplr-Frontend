/**
 * URL-driven state for the vaults explorer.
 *
 * Page, page size, sort key, sort order, status filter and search text all
 * live in the URL so a vaults view is shareable and reloadable. This module
 * owns the mapping from URL sort keys onto backend sort fields
 * (createdAt | amount | endTimestamp | status), the client-side comparator
 * used by the fixture/demo path, and the `useVaultsQuery` hook the explorer
 * reads its state from.
 */

import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { VaultSortBy, VaultSortOrder, VaultStatusFilter } from '../services/api';
import { paginate } from './paginate';
import {
  VAULT_STATUS_ORDER,
  type Vault,
  type VaultStatus,
} from '../types/vault';

/** Rows per vaults page. Kept in sync with the backend default page size. */
export const VAULTS_PAGE_SIZE = 12;

/** Sort keys used in the URL. */
export type VaultSortKey = 'recent' | 'amount' | 'deadline' | 'status';

/** URL sort key -> backend sortBy field. */
export const VAULT_SORT_FIELD_BY_KEY: Record<VaultSortKey, VaultSortBy> = {
  recent: 'createdAt',
  amount: 'amount',
  deadline: 'endTimestamp',
  status: 'status',
};

export type VaultsSortOrder = VaultSortOrder | 'asc' | 'desc';

/** Complete explorer state as parsed from (or written to) the URL. */
export interface VaultsUrlState {
  page: number;
  pageSize: number;
  sortBy: VaultSortKey;
  sortOrder: VaultsSortOrder;
  status: VaultStatusFilter;
  search: string;
}

export const DEFAULT_VAULTS_URL_STATE: VaultsUrlState = {
  page: 1,
  pageSize: VAULTS_PAGE_SIZE,
  sortBy: 'recent',
  sortOrder: 'desc',
  status: 'all',
  search: '',
};

const SORT_KEYS: readonly VaultSortKey[] = ['recent', 'amount', 'deadline', 'status'];
const SORT_ORDERS: readonly VaultsSortOrder[] = ['asc', 'desc'];
const STATUS_VALUES: readonly VaultStatus[] = [...VAULT_STATUS_ORDER];

function parsePositiveInt(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/** Parses explorer state from URL search params, filling in defaults. */
export function parseVaultsQuery(
  params: URLSearchParams,
  defaults: VaultsUrlState = DEFAULT_VAULTS_URL_STATE,
): VaultsUrlState {
  const page = parsePositiveInt(params.get('page'));
  const pageSize = parsePositiveInt(params.get('pageSize'));
  const sortBy = params.get('sortBy') as VaultSortKey | null;
  const sortOrder = params.get('sortOrder') as VaultsSortOrder | null;
  const status = params.get('status');
  return {
    page: page ?? defaults.page,
    pageSize: pageSize ?? defaults.pageSize,
    sortBy: sortBy && SORT_KEYS.includes(sortBy) ? sortBy : defaults.sortBy,
    sortOrder:
      sortOrder && SORT_ORDERS.includes(sortOrder) ? sortOrder : defaults.sortOrder,
    status:
      status && (status === 'all' || STATUS_VALUES.includes(status as VaultStatus))
        ? (status as VaultStatusFilter)
        : defaults.status,
    search: params.get('q') ?? defaults.search,
  };
}

/**
 * Writes `partial` into the given search params, dropping defaults so URLs
 * stay short. Any filter/sort/page-size change resets `page` to 1, because a
 * page index computed for the previous filter is out of range for the new
 * one.
 */
export function applyVaultsQuery(
  params: URLSearchParams,
  partial: Partial<VaultsUrlState>,
): URLSearchParams {
  const next = new URLSearchParams(params);
  const resetsPage =
    partial.sortBy !== undefined ||
    partial.sortOrder !== undefined ||
    partial.status !== undefined ||
    partial.pageSize !== undefined ||
    partial.search !== undefined;
  const state: Partial<VaultsUrlState> = { ...partial };
  if (resetsPage && partial.page === undefined) {
    state.page = 1;
  }

  if (state.page !== undefined) {
    if (state.page > 1) next.set('page', String(state.page));
    else next.delete('page');
  }
  if (state.pageSize !== undefined) {
    if (state.pageSize !== DEFAULT_VAULTS_URL_STATE.pageSize) {
      next.set('pageSize', String(state.pageSize));
    } else {
      next.delete('pageSize');
    }
  }
  if (state.sortBy !== undefined) {
    if (state.sortBy === DEFAULT_VAULTS_URL_STATE.sortBy) next.delete('sortBy');
    else next.set('sortBy', state.sortBy);
  }
  if (state.sortOrder !== undefined) {
    if (state.sortOrder === DEFAULT_VAULTS_URL_STATE.sortOrder) next.delete('sortOrder');
    else next.set('sortOrder', state.sortOrder);
  }
  if (state.status !== undefined) {
    if (state.status === 'all') next.delete('status');
    else next.set('status', state.status);
  }
  if (state.search !== undefined) {
    if (state.search.length === 0) next.delete('q');
    else next.set('q', state.search);
  }
  return next;
}

/** Maps a URL sort key to the backend `sortBy` field. */
export function toBackendSortField(sortKey: VaultSortKey): VaultSortBy {
  return VAULT_SORT_FIELD_BY_KEY[sortKey];
}

function statusRank(status: string): number {
  const index = VAULT_STATUS_ORDER.indexOf(status as VaultStatus);
  return index === -1 ? VAULT_STATUS_ORDER.length : index;
}

function vaultDate(vault: Vault): number {
  const time = Date.parse(vault.deadline || vault.createdAt || '');
  return Number.isNaN(time) ? 0 : time;
}

/**
 * Client-side comparator for the fixture/demo path. Mirrors the backend sort
 * fields so both modes order rows the same way for a given sort key.
 */
export function sortVaults(
  items: readonly Vault[],
  sortBy: VaultSortKey,
  sortOrder: VaultsSortOrder = 'desc',
): Vault[] {
  const factor = sortOrder === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    switch (sortBy) {
      case 'amount':
        return (a.amount - b.amount) * factor;
      case 'status':
        return (statusRank(a.status) - statusRank(b.status)) * factor;
      case 'deadline':
        return (vaultDate(a) - vaultDate(b)) * factor;
      case 'recent':
      default: {
        const aCreated = Date.parse(a.createdAt || a.deadline || '') || 0;
        const bCreated = Date.parse(b.createdAt || b.deadline || '') || 0;
        return (aCreated - bCreated) * factor;
      }
    }
  });
}

/** Client-side status + search filtering for the fixture/demo path. */
export function filterVaults(
  items: readonly Vault[],
  status: VaultStatusFilter,
  search: string,
): Vault[] {
  const needle = search.trim().toLowerCase();
  return items.filter((vault) => {
    const matchesStatus = status === 'all' || vault.status === status;
    const matchesSearch =
      needle.length === 0 || vault.name.toLowerCase().includes(needle);
    return matchesStatus && matchesSearch;
  });
}

/** Pages an already filtered + sorted fixture list. */
export function paginateVaults(
  items: readonly Vault[],
  page: number,
  pageSize: number = VAULTS_PAGE_SIZE,
) {
  return paginate([...items], page, pageSize);
}

/** React hook exposing explorer URL state plus setters that update the URL. */
export function useVaultsQuery() {
  const [searchParams, setSearchParams] = useSearchParams();

  const state = useMemo(
    () => parseVaultsQuery(searchParams),
    [searchParams],
  );

  const update = useCallback(
    (partial: Partial<VaultsUrlState>) => {
      setSearchParams((current) => applyVaultsQuery(current, partial));
    },
    [setSearchParams],
  );

  const setPage = useCallback(
    (page: number) => update({ page }),
    [update],
  );

  return { query: state, update, setPage };
}
