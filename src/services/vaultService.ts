/**
 * Vault data access.
 *
 * `listVaultsPage` requests exactly one page from GET /api/vaults and returns
 * the page items together with the server-reported total, which drives the
 * explorer pagination. `listVaults` keeps the legacy whole-collection shape
 * used by the fixture/demo path and any code that still wants every vault.
 */

import {
  API_BASE_URL,
  buildVaultQuery,
  cached,
  vaultsUrl,
  type RequestOptions,
  type VaultFilter,
} from './api';
import type { Vault, VaultStatus } from '../types/vault';

const VAULTS_PATH = `${API_BASE_URL}/vaults`;

/** One page of vaults plus the total number of matching vaults. */
export interface VaultsPage {
  items: Vault[];
  total: number;
}

interface RawVault {
  id?: string | number;
  _id?: string;
  vaultId?: string;
  name?: string;
  title?: string;
  amount?: number | string;
  targetAmount?: number | string;
  currency?: string;
  status?: string;
  deadline?: string;
  endTimestamp?: string;
  endDate?: string;
  createdAt?: string;
}

function toNumber(value: number | string | undefined): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function toDate(value: string | undefined, fallback = ''): string {
  return value && value.length > 0 ? value : fallback;
}

/** Normalizes one backend vault row into the UI `Vault` shape. */
export function normalizeVault(raw: RawVault): Vault {
  const id = raw.id ?? raw._id ?? raw.vaultId;
  const createdAt = toDate(raw.createdAt);
  return {
    id: id === undefined ? '' : String(id),
    name: raw.name ?? raw.title ?? 'Untitled vault',
    amount: toNumber(raw.amount ?? raw.targetAmount),
    currency: raw.currency ?? 'USDC',
    status: (raw.status ?? 'active') as VaultStatus,
    deadline: toDate(raw.deadline ?? raw.endTimestamp ?? raw.endDate, createdAt),
    createdAt,
  };
}

function extractItems(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    for (const key of ['items', 'vaults', 'data', 'results']) {
      if (Array.isArray(record[key])) return record[key] as unknown[];
    }
  }
  return [];
}

function extractTotal(payload: unknown, itemCount: number): number {
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const record = payload as Record<string, unknown>;
    for (const key of ['total', 'totalCount', 'totalItems', 'count']) {
      const value = record[key];
      if (typeof value === 'number' && Number.isFinite(value)) return value;
      if (typeof value === 'string' && value.length > 0) {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) return parsed;
      }
    }
  }
  // Bare-array responses carry no total; fall back to the returned row count.
  return itemCount;
}

/**
 * Parses a /vaults response into `{ items, total }`. Accepts both the
 * enveloped shape (`{ items, total }` and its backend siblings) and a bare
 * array, whose total falls back to the returned item count.
 */
export function parseVaultsPage(payload: unknown): VaultsPage {
  const items = extractItems(payload).map((raw) => normalizeVault(raw as RawVault));
  return { items, total: extractTotal(payload, items.length) };
}

/** Fetches a single vaults page with server-side paging, sorting and filters. */
export async function listVaultsPage(
  filter: VaultFilter = {},
  options: RequestOptions = {},
): Promise<VaultsPage> {
  const params = buildVaultQuery(filter);
  const payload = await cached(VAULTS_PATH, params, options);
  return parseVaultsPage(payload);
}

/** URL the page fetch uses, including every query param. Exposed for tests. */
export function vaultsPageUrl(filter: VaultFilter = {}): string {
  return vaultsUrl(VAULTS_PATH, filter);
}

/**
 * Legacy whole-collection accessor. The backend always pages, so this simply
 * returns the requested page's items; the fixture/demo explorer path and the
 * existing tests rely on this signature.
 */
export async function listVaults(
  filter: VaultFilter = {},
  options: RequestOptions = {},
): Promise<Vault[]> {
  const page = await listVaultsPage(filter, options);
  return page.items;
}
