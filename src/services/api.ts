/**
 * HTTP layer for the Disciplr backend API.
 *
 * The backend exposes `GET /api/vaults` with query params understood by its
 * queryParser middleware: page, pageSize, sortBy (createdAt | amount |
 * endTimestamp | status), sortOrder (asc | desc), plus status and creator
 * filters. This module builds those params from a typed filter, performs
 * abortable JSON requests, and keeps a small TTL cache whose key is derived
 * from every query param so two different pages never share an entry.
 */

import type { VaultStatus } from '../types/vault';

/** Sort fields the backend vaults route accepts. */
export type VaultSortBy = 'createdAt' | 'amount' | 'endTimestamp' | 'status';

/** Sort directions the backend vaults route accepts. */
export type SortOrder = 'asc' | 'desc';

/** Status filter values understood by both the UI and the backend. */
export type VaultStatusFilter = VaultStatus | 'all';

/**
 * Query filter for the vaults collection. Every field is optional; omitted
 * fields are left out of the query string entirely so the backend defaults
 * apply.
 */
export interface VaultFilter {
  page?: number;
  pageSize?: number;
  sortBy?: VaultSortBy;
  sortOrder?: SortOrder;
  status?: VaultStatusFilter;
  creator?: string;
  search?: string;
}

export interface RequestOptions {
  signal?: AbortSignal;
  fetcher?: typeof fetch;
}

const DEFAULT_CACHE_TTL_MS = 30_000;

const env = (import.meta.env ?? {}) as Record<string, string | undefined>;

export const API_BASE_URL: string = env.VITE_API_BASE_URL || '/api';

/**
 * The vaults explorer runs in one of two modes:
 * - `api`: real requests against GET /api/vaults with server-side pagination.
 * - `fixture`: local/demo data with client-side pagination.
 *
 * `VITE_API_MODE` opts in explicitly; when it is unset the app stays on the
 * fixture path, which also keeps unit tests hermetic.
 */
export function isApiMode(): boolean {
  const flag = env.VITE_API_MODE ?? env.VITE_VAULTS_API_MODE;
  if (typeof flag === 'string') {
    return flag === 'true' || flag === '1';
  }
  return false;
}

function appendParam(params: URLSearchParams, key: string, value: unknown): void {
  if (value === undefined || value === null) return;
  const text = String(value);
  if (text.length === 0) return;
  params.set(key, text);
}

/**
 * Translates a vault filter into backend query params. Sorting and paging
 * fields map one-to-one onto the queryParser contract; `status: 'all'` and an
 * empty `search` are dropped because the backend treats their absence the
 * same way.
 */
export function buildVaultQuery(filter: VaultFilter = {}): URLSearchParams {
  const params = new URLSearchParams();
  appendParam(params, 'page', filter.page);
  appendParam(params, 'pageSize', filter.pageSize);
  appendParam(params, 'sortBy', filter.sortBy);
  appendParam(params, 'sortOrder', filter.sortOrder);
  if (filter.status && filter.status !== 'all') {
    appendParam(params, 'status', filter.status);
  }
  appendParam(params, 'creator', filter.creator);
  appendParam(params, 'search', filter.search);
  return params;
}

/** Builds the request URL for a path plus vault query params. */
export function vaultsUrl(path: string, filter: VaultFilter = {}): string {
  const params = buildVaultQuery(filter);
  const query = params.toString();
  return query.length > 0 ? `${path}?${query}` : path;
}

/**
 * Cache key for a request path plus query params. The full param string is
 * part of the key, so changing any single param (page, sort, status, ...)
 * yields a distinct entry.
 */
export function cacheKey(path: string, params: URLSearchParams): string {
  return `${path}?${params.toString()}`;
}

interface CacheEntry {
  expiresAt: number;
  value: unknown;
}

const responseCache = new Map<string, CacheEntry>();

/** Clears the in-memory API cache. Exposed for tests and route changes. */
export function clearApiCache(): void {
  responseCache.clear();
}

function readCache<T>(key: string): { hit: boolean; value?: T } {
  const entry = responseCache.get(key);
  if (!entry) return { hit: false };
  if (entry.expiresAt <= Date.now()) {
    responseCache.delete(key);
    return { hit: false };
  }
  return { hit: true, value: entry.value as T };
}

function writeCache(key: string, value: unknown, ttlMs: number): void {
  responseCache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

/**
 * Performs a JSON GET request, caching successful responses under a key that
 * includes every query param. Aborted or failed requests are never cached.
 */
export async function cached<T>(
  path: string,
  params: URLSearchParams,
  options: RequestOptions & { ttlMs?: number } = {},
): Promise<T> {
  const key = cacheKey(path, params);
  const ttlMs = options.ttlMs ?? DEFAULT_CACHE_TTL_MS;
  const cachedValue = readCache<T>(key);
  if (cachedValue.hit) return cachedValue.value as T;

  const value = await requestJson<T>(path, params, options);
  writeCache(key, value, ttlMs);
  return value;
}

/** Performs an abortable JSON GET for `path?params` without caching. */
export async function requestJson<T>(
  path: string,
  params: URLSearchParams,
  options: RequestOptions = {},
): Promise<T> {
  const fetcher = options.fetcher ?? fetch;
  const query = params.toString();
  const url = query.length > 0 ? `${path}?${query}` : path;
  const response = await fetcher(url, { signal: options.signal });
  if (!response.ok) {
    throw new Error(`API request failed with status ${response.status}.`);
  }
  return (await response.json()) as T;
}
