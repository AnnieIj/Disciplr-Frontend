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

function getRetryAfterSeconds(res: Response): number | null {
  const header = res.headers.get('retry-after');
  if (!header) return null;
  const n = Number(header);
  if (Number.isFinite(n) && n >= 0) return Math.ceil(n);
  const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.max(0, Math.ceil((date - Date.now()) / 1000));
  return null;
}

export class PrivacyApiError extends ApiError {
  retryAfterSeconds: number | null;
  constructor(message: string, status: number, retryAfterSeconds: number | null = null) {
    super(message, status);
    this.name = 'PrivacyApiError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function privacyRequest(path: string, init: RequestInit & { creator?: string } = {}): Promise<Response> {
  const baseUrl = getRawApiBase();
  if (!baseUrl) throw new ApiError('API not configured', 0);
  const { creator, headers, ...rest } = init;
  const res = await fetch(`${baseUrl}${path}`, {
    ...rest,
    headers: {
      'content-type': 'application/json',
      ...(creator ? { 'X-Disciplr-Wallet-Address': creator } : {}),
      ...(headers ?? {}),
    },
  });
  if (res.status === 429) {
    const retryAfterSeconds = getRetryAfterSeconds(res);
    throw new PrivacyApiError(`HTTP 429`, 429, retryAfterSeconds);
  }
  if (!res.ok) {
    const rawBody: unknown = await res.json().catch(() => ({}));
    const body = isRecord(rawBody) ? (rawBody as { error?: unknown }) : {};
    const serverError = typeof body.error === 'string' ? body.error : undefined;
    throw new ApiError(serverError || `HTTP ${res.status}`, res.status);
  }
  return res;
}

export async function apiExportMyData(creator: string): Promise<unknown> {
  if (!isApiEnabled()) throw new ApiError('API not configured', 0);
  const endpoint = `/api/privacy/export?creator=${encodeURIComponent(creator)}`;
  const res = await privacyRequest(endpoint, { method: 'GET', creator });
  const raw = await res.json().catch(() => null);
  if (isRecord(raw) && 'data' in raw) return (raw as { data: unknown }).data;
  return raw;
}

export async function apiDeleteAccount(creator?: string): Promise<void> {
  if (!isApiEnabled()) throw new ApiError('API not configured', 0);
  await privacyRequest('/api/privacy/account', { method: 'DELETE', creator });
}

export interface ApiNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  category: string;
  isUrgent: boolean;
  isRead: boolean;
  timestamp: string;
  activityId?: string;
}

export interface ApiNotificationListOptions {
  cursor?: string;
  status?: "all" | "read" | "unread";
  includeArchived?: boolean;
  limit?: number;
}

export interface ApiNotificationListResult {
  items: ApiNotification[];
  nextCursor: string | null;
}

export function parseApiNotification(raw: unknown): ParseResult<ApiNotification> {
  if (!isRecord(raw)) {
    return { ok: false, issues: ["Notification must be an object."] };
  }
  const issues: string[] = [];
  if (!isNonEmptyString(raw.id)) {
    issues.push("Notification id must be a non-empty string.");
  }
  if (issues.length > 0) return { ok: false, issues };

  const id = (raw.id as string).trim();
  const type = isNonEmptyString(raw.type) ? raw.type : "system_announcement";
  const title = isNonEmptyString(raw.title) ? raw.title : "Notification";
  const message =
    typeof raw.message === "string"
      ? raw.message
      : typeof raw.body === "string"
        ? raw.body
        : "";
  const category = isNonEmptyString(raw.category) ? raw.category : "system";
  const isUrgent = Boolean(raw.isUrgent ?? raw.urgent ?? false);
  const isRead = Boolean(raw.isRead ?? raw.read ?? (typeof raw.readAt === "string" && raw.readAt.length > 0));
  const rawTs = raw.timestamp ?? raw.createdAt ?? raw.updatedAt;
  const timestamp =
    typeof rawTs === "string" && !Number.isNaN(Date.parse(rawTs))
      ? new Date(rawTs).toISOString()
      : new Date(0).toISOString();
  const activityId = isNonEmptyString(raw.activityId) ? raw.activityId.trim() : undefined;

  return {
    ok: true,
    value: {
      id,
      type,
      title,
      message,
      category,
      isUrgent,
      isRead,
      timestamp,
      ...(activityId ? { activityId } : {}),
    },
  };
}

export function isApiNotification(raw: unknown): raw is ApiNotification {
  return parseApiNotification(raw).ok;
}

export async function apiListNotifications(
  options: ApiNotificationListOptions = {},
): Promise<ApiNotificationListResult> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const params = new URLSearchParams();
  if (options.cursor) params.set("cursor", options.cursor);
  if (options.status) params.set("status", options.status);
  if (options.includeArchived !== undefined) {
    params.set("includeArchived", String(options.includeArchived));
  }
  if (typeof options.limit === "number" && Number.isFinite(options.limit)) {
    params.set("limit", String(options.limit));
  }
  const qs = params.toString();
  const endpoint = `/notifications${qs ? `?${qs}` : ""}`;
  const raw = await request<unknown>(endpoint);

  let rawItems: unknown[];
  let nextCursor: string | null = null;

  if (Array.isArray(raw)) {
    rawItems = raw;
  } else if (isRecord(raw) && Array.isArray(raw.items)) {
    rawItems = raw.items;
    nextCursor = isNonEmptyString(raw.nextCursor) ? raw.nextCursor : null;
  } else if (isRecord(raw) && Array.isArray(raw.notifications)) {
    rawItems = raw.notifications;
    nextCursor = isNonEmptyString(raw.nextCursor) ? raw.nextCursor : null;
  } else {
    throw invalidResponseError(endpoint, ["Expected a list of notifications."]);
  }

  const items: ApiNotification[] = [];
  rawItems.forEach((entry, index) => {
    const parsed = parseApiNotification(entry);
    if (!parsed.ok) {
      logger.warn("Dropping invalid notification from API response", {
        endpoint,
        index,
        issues: parsed.issues,
      });
      return;
    }
    items.push(parsed.value);
  });

  return { items, nextCursor };
}

export async function apiMarkNotificationRead(id: string): Promise<void> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const endpoint = `/notifications/${encodeURIComponent(id)}/read`;
  await request<unknown>(endpoint, { method: "PATCH" });
}

export async function apiMarkAllNotificationsRead(): Promise<void> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  await request<unknown>("/notifications/read-all", { method: "POST" });
}

export interface OrgAnalyticsTeamPerformance {
  creator: string;
  vaultCount: number;
  totalAmount: string;
  successRate: number;
}

export interface OrgAnalytics {
  orgId: string;
  analytics: {
    totalCapital: string;
    successRate: number;
    activeVaults: number;
    completedVaults: number;
    failedVaults: number;
  };
  teamPerformance: OrgAnalyticsTeamPerformance[];
  generatedAt: string;
}

export interface OrgRiskAnalytics {
  orgId: string;
  generatedAt: string;
  range: { startDate: string; endDate: string };
  analytics: {
    totalVaults: number;
    activeVaults: number;
    resolvedVaults: number;
    slashedVaults: number;
    slashRate: number;
    capitalAtRisk: string;
  };
}

function parseNonNegativeInteger(value: unknown): number | null {
  if (!isFiniteNumericValue(value)) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function parseRatio(value: unknown): number | null {
  if (!isFiniteNumericValue(value)) return null;
  const parsed = Number(value);
  return parsed >= 0 && parsed <= 1 ? parsed : null;
}

function normalizeUsdcAmount(value: unknown): string | null {
  if (!isFiniteNumericValue(value)) return null;
  const amount = String(value).trim();
  const match = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(amount);
  if (!match || (!match[2] && !match[3])) return null;

  const exponent = Number(match[4] ?? 0);
  if (!Number.isInteger(exponent) || Math.abs(exponent) > 100) return null;
  const digits = `${match[2]}${match[3] ?? ""}` || "0";
  const decimalIndex = match[2].length + exponent;
  const integer = decimalIndex <= 0
    ? "0"
    : decimalIndex >= digits.length
      ? `${digits}${"0".repeat(decimalIndex - digits.length)}`
      : digits.slice(0, decimalIndex);
  const fractional = decimalIndex <= 0
    ? `${"0".repeat(-decimalIndex)}${digits}`
    : decimalIndex >= digits.length
      ? ""
      : digits.slice(decimalIndex);
  const normalizedFraction = fractional.replace(/0+$/, "");
  if (normalizedFraction.length > 7) return null;
  return `${match[1]}${integer}${normalizedFraction ? `.${normalizedFraction}` : ""}`;
}

export function parseApiOrgAnalytics(raw: unknown): ParseResult<OrgAnalytics> {
  if (!isRecord(raw) || !isRecord(raw.analytics) || !Array.isArray(raw.teamPerformance)) {
    return { ok: false, issues: ["Organization analytics must include analytics and teamPerformance."] };
  }

  const issues: string[] = [];
  const summary = raw.analytics;
  if (!isNonEmptyString(raw.orgId)) issues.push("Organization analytics orgId must be a non-empty string.");
  const totalCapital = normalizeUsdcAmount(summary.totalCapital);
  if (totalCapital === null) issues.push("Organization totalCapital must be a valid USDC amount.");
  const successRate = parseRatio(summary.successRate);
  if (successRate === null) issues.push("Organization successRate must be a ratio between 0 and 1.");
  const activeVaults = parseNonNegativeInteger(summary.activeVaults);
  if (activeVaults === null) issues.push("Organization activeVaults must be a non-negative integer.");
  const completedVaults = parseNonNegativeInteger(summary.completedVaults);
  if (completedVaults === null) issues.push("Organization completedVaults must be a non-negative integer.");
  const failedVaults = parseNonNegativeInteger(summary.failedVaults);
  if (failedVaults === null) issues.push("Organization failedVaults must be a non-negative integer.");
  if (!isNonEmptyString(raw.generatedAt)) issues.push("Organization generatedAt must be a non-empty string.");

  const teamPerformance: OrgAnalyticsTeamPerformance[] = [];
  raw.teamPerformance.forEach((entry, index) => {
    if (!isRecord(entry)) {
      issues.push(`teamPerformance[${index}] must be an object.`);
      return;
    }
    const vaultCount = parseNonNegativeInteger(entry.vaultCount);
    const memberSuccessRate = parseRatio(entry.successRate);
    if (!isNonEmptyString(entry.creator)) issues.push(`teamPerformance[${index}].creator must be a non-empty string.`);
    if (vaultCount === null) issues.push(`teamPerformance[${index}].vaultCount must be a non-negative integer.`);
    const totalAmount = normalizeUsdcAmount(entry.totalAmount);
    if (totalAmount === null) issues.push(`teamPerformance[${index}].totalAmount must be a valid USDC amount.`);
    if (memberSuccessRate === null) issues.push(`teamPerformance[${index}].successRate must be a ratio between 0 and 1.`);
    if (isNonEmptyString(entry.creator) && vaultCount !== null && totalAmount !== null && memberSuccessRate !== null) {
      teamPerformance.push({
        creator: entry.creator,
        vaultCount,
        totalAmount,
        successRate: memberSuccessRate,
      });
    }
  });

  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    value: {
      orgId: raw.orgId as string,
      analytics: {
        totalCapital: totalCapital as string,
        successRate: successRate as number,
        activeVaults: activeVaults as number,
        completedVaults: completedVaults as number,
        failedVaults: failedVaults as number,
      },
      teamPerformance,
      generatedAt: raw.generatedAt as string,
    },
  };
}

export function parseApiOrgRiskAnalytics(raw: unknown): ParseResult<OrgRiskAnalytics> {
  if (!isRecord(raw) || !isRecord(raw.analytics) || !isRecord(raw.range)) {
    return { ok: false, issues: ["Organization risk analytics must include analytics and range."] };
  }

  const issues: string[] = [];
  const analytics = raw.analytics;
  if (!isNonEmptyString(raw.orgId)) issues.push("Organization risk orgId must be a non-empty string.");
  if (!isNonEmptyString(raw.generatedAt)) issues.push("Organization risk generatedAt must be a non-empty string.");
  if (!isNonEmptyString(raw.range.startDate)) issues.push("Organization risk range startDate must be a non-empty string.");
  if (!isNonEmptyString(raw.range.endDate)) issues.push("Organization risk range endDate must be a non-empty string.");

  const counts = {
    totalVaults: parseNonNegativeInteger(analytics.totalVaults),
    activeVaults: parseNonNegativeInteger(analytics.activeVaults),
    resolvedVaults: parseNonNegativeInteger(analytics.resolvedVaults),
    slashedVaults: parseNonNegativeInteger(analytics.slashedVaults),
  };
  for (const [field, value] of Object.entries(counts)) {
    if (value === null) issues.push(`Organization risk ${field} must be a non-negative integer.`);
  }
  const slashRate = parseRatio(analytics.slashRate);
  if (slashRate === null) issues.push("Organization risk slashRate must be a ratio between 0 and 1.");
  const capitalAtRisk = normalizeUsdcAmount(analytics.capitalAtRisk);
  if (capitalAtRisk === null) issues.push("Organization capitalAtRisk must be a valid USDC amount.");

  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    value: {
      orgId: raw.orgId as string,
      generatedAt: raw.generatedAt as string,
      range: {
        startDate: raw.range.startDate as string,
        endDate: raw.range.endDate as string,
      },
      analytics: {
        totalVaults: counts.totalVaults as number,
        activeVaults: counts.activeVaults as number,
        resolvedVaults: counts.resolvedVaults as number,
        slashedVaults: counts.slashedVaults as number,
        slashRate: slashRate as number,
        capitalAtRisk: capitalAtRisk as string,
      },
    },
  };
}

export async function apiGetOrgAnalytics(orgId: string, signal?: AbortSignal): Promise<OrgAnalytics> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const endpoint = `/organizations/${encodeURIComponent(orgId)}/analytics`;
  const raw = await request<unknown>(endpoint, { signal, responseMode: "body" });
  const parsed = parseApiOrgAnalytics(raw);
  if (!parsed.ok) throw invalidResponseError(endpoint, parsed.issues);
  if (parsed.value.orgId !== orgId) throw invalidResponseError(endpoint, ["Response orgId does not match the requested organization."]);
  return parsed.value;
}

export async function apiGetOrgRisk(
  orgId: string,
  range?: { from?: string; to?: string },
  signal?: AbortSignal,
): Promise<OrgRiskAnalytics> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const query = new URLSearchParams();
  if (range?.from) query.set("startDate", range.from);
  if (range?.to) query.set("endDate", range.to);
  const queryString = query.toString();
  const suffix = queryString ? `?${queryString}` : "";
  const endpoint = `/organizations/${encodeURIComponent(orgId)}/analytics/risk${suffix}`;
  const raw = await request<unknown>(endpoint, { signal, responseMode: "body" });
  const parsed = parseApiOrgRiskAnalytics(raw);
  if (!parsed.ok) throw invalidResponseError(endpoint, parsed.issues);
  if (parsed.value.orgId !== orgId) throw invalidResponseError(endpoint, ["Response orgId does not match the requested organization."]);
  return parsed.value;
}
