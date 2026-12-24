/**
 * Thin client for the Disciplr API (https://github.com/Disciplr-Org/Disciplr-backend).
 *
 * The base URL comes from `VITE_API`. When it is unset, the app runs fully offline on the
 * bundled fixtures (see vaultService.ts).
 */
import type { Vault, VaultTransaction, Milestone, VaultStatus } from "../types/vault";
import type { ValidationTask } from "../Zustand/Store";
import type { VaultActivityRecord } from "./vaultService";
import {
  mapApiVaultsToValidationHistory,
  mapApiVaultsToValidationTasks,
} from "./validationAdapter";
import { verifyCreateIntegrity } from "./createIntegrity";
import { formatDate, formatUsdc } from "../utils/format";
import { usdcToStroops, allocateStroops, stroopsToUsdc } from "../utils/allocation";
import { withTimeout, ConnectTimeoutError } from "../utils/withTimeout";
import { logger } from "../utils/logger";
import { useConnectivityStore } from "./connectivity";
import { getAccessToken, refreshOnce, clearTokens } from "./authSession";
import { getSession } from "../Zustand/sessionBoundary";
import { isValidStellarAddress } from "../utils/stellarAddress";
import {
  APP_EXPECTED_NETWORK,
  getNetworkMismatchMessage,
  isWrongNetworkResponse,
  toBackendNetworkId,
} from "../utils/networkMismatch";
import { isDemoModeActive } from "./demoMode";
import { env } from "../config/env";
import { addBreadcrumb, normaliseApiEndpoint } from "../utils/breadcrumbs";

export const getRawApiBase = (): string | null => {
  const raw = env.apiBase?.trim();
  return raw ? raw.replace(/\/+$/, "") : null;
};

export const API_BASE: string | null = getRawApiBase();
export const isApiEnabled = (): boolean => getRawApiBase() !== null;


export type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; issues: string[] };

const BAD_GATEWAY_STATUS = 502;

/**
 * Fallback transaction/activity type used when the API returns an unrecognized
 * `type` string. Consumers must render a safe label for this value.
 */
export const FALLBACK_ACTIVITY_TYPE: VaultTransaction["type"] = "unknown";

/** Tracks which unknown type strings have already been logged to avoid log spam. */
const _loggedUnknownTypes = new Set<string>();

/**
 * Fallback activity status used when the API returns an unrecognized `status`
 * string.
 */
export const FALLBACK_ACTIVITY_STATUS: VaultActivityRecord["status"] = "pending";

const VALID_VAULT_STATUSES: ReadonlySet<string> = new Set<VaultStatus>([
  "active",
  "pending_validation",
  "completed",
  "failed",
  "cancelled",
]);

const VALID_ACTIVITY_TYPES: ReadonlySet<string> = new Set<VaultTransaction["type"]>([
  "create",
  "validate",
  "release",
  "redirect",
]);

const VALID_ACTIVITY_STATUSES: ReadonlySet<string> = new Set<VaultActivityRecord["status"]>([
  "confirmed",
  "pending",
  "failed",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isFiniteNumericValue(value: unknown): value is string | number {
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "string") {
    return value.trim().length > 0 && Number.isFinite(Number(value));
  }
  return false;
}

function parseFiniteAmount(value: unknown, fallback = 0): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function normalizeActivityType(type: unknown): VaultTransaction["type"] {
  if (typeof type === "string" && VALID_ACTIVITY_TYPES.has(type)) {
    return type as VaultTransaction["type"];
  }
  const key = typeof type === "string" ? type : String(type);
  if (!_loggedUnknownTypes.has(key)) {
    _loggedUnknownTypes.add(key);
    logger.warn("normalizeActivityType: unrecognised transaction type; mapping to 'unknown'", { type });
  }
  return FALLBACK_ACTIVITY_TYPE;
}

/** Exposed for tests only — resets the once-per-type log guard. */
export function _resetLoggedUnknownTypes(): void {
  _loggedUnknownTypes.clear();
}

export function normalizeActivityStatus(status: unknown): VaultActivityRecord["status"] {
  if (typeof status === "string" && VALID_ACTIVITY_STATUSES.has(status)) {
    return status as VaultActivityRecord["status"];
  }
  return FALLBACK_ACTIVITY_STATUS;
}

function invalidResponseError(endpoint: string, issues: string[]): ApiError {
  return new ApiError(
    `Invalid API response from ${endpoint}`,
    BAD_GATEWAY_STATUS,
    issues,
  );
}

export interface ApiMilestone { id: string; title: string; amount: string; dueDate: string; status: string }

export function parseApiMilestone(raw: unknown): ParseResult<ApiMilestone> {
  if (!isRecord(raw)) {
    return { ok: false, issues: ["Milestone must be an object."] };
  }
  const issues: string[] = [];
  if (!isNonEmptyString(raw.id)) issues.push("Milestone id must be a non-empty string.");
  if (typeof raw.title !== "string") issues.push("Milestone title must be a string.");
  if (!isFiniteNumericValue(raw.amount)) issues.push("Milestone amount must be a finite numeric value.");
  if (typeof raw.dueDate !== "string") issues.push("Milestone dueDate must be a string.");
  if (typeof raw.status !== "string") issues.push("Milestone status must be a string.");
  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    value: {
      id: raw.id as string,
      title: raw.title as string,
      amount: String(raw.amount),
      dueDate: raw.dueDate as string,
      status: raw.status as string,
    },
  };
}

export function isApiMilestone(raw: unknown): raw is ApiMilestone {
  return parseApiMilestone(raw).ok;
}

export interface ApiActivity { id: string; type: string; vaultId: string; amount: string; fee?: string | number; status: string; hash: string; memo: string; createdAt: string }

export function parseApiActivity(raw: unknown): ParseResult<ApiActivity> {
  if (!isRecord(raw)) {
    return { ok: false, issues: ["Activity must be an object."] };
  }
  const issues: string[] = [];
  if (!isNonEmptyString(raw.id)) issues.push("Activity id must be a non-empty string.");
  if (!isNonEmptyString(raw.type)) issues.push("Activity type must be a non-empty string.");
  if (raw.vaultId !== undefined && typeof raw.vaultId !== "string") {
    issues.push("Activity vaultId must be a string.");
  }
  if (!isFiniteNumericValue(raw.amount)) issues.push("Activity amount must be a finite numeric value.");
  if (raw.fee != null && !isFiniteNumericValue(raw.fee)) issues.push("Activity fee must be a finite numeric value.");
  if (typeof raw.status !== "string") issues.push("Activity status must be a string.");
  if (typeof raw.hash !== "string") issues.push("Activity hash must be a string.");
  if (raw.memo !== undefined && typeof raw.memo !== "string") {
    issues.push("Activity memo must be a string.");
  }
  if (typeof raw.createdAt !== "string") issues.push("Activity createdAt must be a string.");
  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    value: {
      id: raw.id as string,
      type: raw.type as string,
      vaultId: typeof raw.vaultId === "string" ? raw.vaultId : "",
      amount: String(raw.amount),
      ...(raw.fee != null ? { fee: String(raw.fee) } : {}),
      status: raw.status as string,
      hash: raw.hash as string,
      memo: typeof raw.memo === "string" ? raw.memo : "",
      createdAt: raw.createdAt as string,
    },
  };
}

export function isApiActivity(raw: unknown): raw is ApiActivity {
  return parseApiActivity(raw).ok;
}

export interface ApiVault {
  id: string; name?: string; creator: string; amount: string; status: string; startDate: string; endDate: string;
  verifier: string; successDestination: string; failureDestination: string; createdAt: string; updatedAt: string;
  milestones: ApiMilestone[]; activity?: ApiActivity[]; cancelledAt?: string;
}

export function parseApiVault(raw: unknown): ParseResult<ApiVault> {
  if (!isRecord(raw)) {
    return { ok: false, issues: ["Vault must be an object."] };
  }
  const issues: string[] = [];
  if (!isNonEmptyString(raw.id)) issues.push("Vault id must be a non-empty string.");
  if (raw.name !== undefined && typeof raw.name !== "string") {
    issues.push("Vault name must be a string when present.");
  }
  if (!isNonEmptyString(raw.creator)) issues.push("Vault creator must be a non-empty string.");
  if (!isFiniteNumericValue(raw.amount)) issues.push("Vault amount must be a finite numeric value.");
  if (typeof raw.status !== "string" || !VALID_VAULT_STATUSES.has(raw.status)) {
    issues.push("Vault status must be a known vault status.");
  }
  if (raw.startDate !== undefined && typeof raw.startDate !== "string") {
    issues.push("Vault startDate must be a string when present.");
  }
  if (!isNonEmptyString(raw.endDate)) issues.push("Vault endDate must be a non-empty string.");
  if (raw.verifier !== undefined && typeof raw.verifier !== "string") {
    issues.push("Vault verifier must be a string when present.");
  }
  if (typeof raw.successDestination !== "string") {
    issues.push("Vault successDestination must be a string.");
  }
  if (typeof raw.failureDestination !== "string") {
    issues.push("Vault failureDestination must be a string.");
  }
  if (!isNonEmptyString(raw.createdAt)) issues.push("Vault createdAt must be a non-empty string.");
  if (raw.updatedAt !== undefined && typeof raw.updatedAt !== "string") {
    issues.push("Vault updatedAt must be a string when present.");
  }

  const milestones: ApiMilestone[] = [];
  if (raw.milestones !== undefined && raw.milestones !== null) {
    if (!Array.isArray(raw.milestones)) {
      issues.push("Vault milestones must be an array when present.");
    } else {
      raw.milestones.forEach((item, index) => {
        const parsed = parseApiMilestone(item);
        if (!parsed.ok) {
          issues.push(...parsed.issues.map((issue) => `milestones[${index}]: ${issue}`));
        } else {
          milestones.push(parsed.value);
        }
      });
    }
  }

  let activity: ApiActivity[] | undefined;
  if (raw.activity !== undefined && raw.activity !== null) {
    if (!Array.isArray(raw.activity)) {
      issues.push("Vault activity must be an array when present.");
    } else {
      activity = [];
      raw.activity.forEach((item, index) => {
        const parsed = parseApiActivity(item);
        if (!parsed.ok) {
          issues.push(...parsed.issues.map((issue) => `activity[${index}]: ${issue}`));
        } else {
          activity!.push(parsed.value);
        }
      });
    }
  }

  if (issues.length > 0) return { ok: false, issues };

  return {
    ok: true,
    value: {
      id: raw.id as string,
      ...(typeof raw.name === "string" ? { name: raw.name } : {}),
      creator: raw.creator as string,
      amount: String(raw.amount),
      status: raw.status as string,
      startDate: typeof raw.startDate === "string" ? raw.startDate : "",
      endDate: raw.endDate as string,
      verifier: typeof raw.verifier === "string" ? raw.verifier : "",
      successDestination: raw.successDestination as string,
      failureDestination: raw.failureDestination as string,
      createdAt: raw.createdAt as string,
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
      milestones,
      ...(activity !== undefined ? { activity } : {}),
      ...(typeof raw.cancelledAt === "string" ? { cancelledAt: raw.cancelledAt } : {}),
    },
  };
}

export function isApiVault(raw: unknown): raw is ApiVault {
  return parseApiVault(raw).ok;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public details: string[] = [],
    public serverError?: string,
    public attempts: number = 1,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;
export const DEFAULT_MAX_RETRIES = 2;
export const DEFAULT_BASE_BACKOFF_MS = 300;
export const RETRYABLE_STATUSES = new Set([502, 503, 504]);

export type SleepFn = (ms: number, signal?: AbortSignal) => Promise<void>;

export interface FetchPolicyOptions {
  timeoutMs?: number;
  maxRetries?: number;
  baseBackoffMs?: number;
  sleep?: SleepFn;
  random?: () => number;
  fetchImpl?: typeof fetch;
  /** When set, allows exactly one retry of a POST on network failure or 504. */
  allowPostRetry?: boolean;
}

export interface FetchPolicyResult {
  response: Response;
  attempts: number;
}

function createAbortError(signal?: AbortSignal): Error {
  if (signal?.reason instanceof Error) {
    return signal.reason;
  }
  const err = new Error("The operation was aborted.");
  err.name = "AbortError";
  return err;
}

function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  return (
    typeof err === "object" &&
    err !== null &&
    "name" in err &&
    (err as { name?: unknown }).name === "AbortError"
  );
}

/**
 * Computes jittered exponential backoff in milliseconds.
 * Full-half jitter: [0.5 * base * 2^retryIndex, base * 2^retryIndex].
 */
export function computeBackoffMs(
  retryIndex: number,
  baseMs: number = DEFAULT_BASE_BACKOFF_MS,
  random: () => number = Math.random,
): number {
  const exponential = baseMs * 2 ** retryIndex;
  const jitter = 0.5 + random() * 0.5;
  return Math.round(exponential * jitter);
}

export function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError(signal));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError(signal));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function fetchWithPolicy(
  url: string,
  init?: RequestInit,
  policy?: FetchPolicyOptions,
): Promise<FetchPolicyResult> {
  const method = (init?.method ?? "GET").toUpperCase();
  const isIdempotent = method === "GET";
  // POSTs with an idempotency key may retry exactly once on network failure/504.
  const postRetryAllowed = !isIdempotent && (policy?.allowPostRetry ?? false);
  const maxRetries = isIdempotent
    ? (policy?.maxRetries ?? DEFAULT_MAX_RETRIES)
    : postRetryAllowed ? 1 : 0;
  const timeoutMs = policy?.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const baseBackoffMs = policy?.baseBackoffMs ?? DEFAULT_BASE_BACKOFF_MS;
  const sleep = policy?.sleep ?? defaultSleep;
  const random = policy?.random ?? Math.random;
  const fetchFn = policy?.fetchImpl ?? fetch;
  const callerSignal = init?.signal ?? undefined;

  if (callerSignal?.aborted) {
    throw createAbortError(callerSignal);
  }

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    const attemptController = new AbortController();
    let timedOut = false;

    const onCallerAbort = () => {
      attemptController.abort(callerSignal?.reason);
    };

    if (callerSignal) {
      if (callerSignal.aborted) {
        throw createAbortError(callerSignal);
      }
      callerSignal.addEventListener("abort", onCallerAbort, { once: true });
    }

    let res: Response;
    try {
      const wrapped = withTimeout(
        fetchFn(url, { ...init, signal: attemptController.signal }),
        timeoutMs,
        () => {
          timedOut = true;
          attemptController.abort();
        },
      );
      res = await wrapped;
    } catch (err) {
      if (callerSignal?.aborted || (!timedOut && isAbortError(err))) {
        throw err;
      }
      if (timedOut || err instanceof ConnectTimeoutError) {
        throw new ApiError(
          `Request timed out after ${timeoutMs}ms.`,
          0,
          [],
          undefined,
          attempt,
        );
      }
      if (attempt <= maxRetries) {
        const delay = computeBackoffMs(attempt - 1, baseBackoffMs, random);
        await sleep(delay, callerSignal);
        continue;
      }
      throw new ApiError("Could not reach the Disciplr API.", 0, [], undefined, attempt);
    } finally {
      callerSignal?.removeEventListener("abort", onCallerAbort);
    }

    if (RETRYABLE_STATUSES.has(res.status) && attempt <= maxRetries) {
      const delay = computeBackoffMs(attempt - 1, baseBackoffMs, random);
      await sleep(delay, callerSignal);
      continue;
    }

    return { response: res, attempts: attempt };
  }

  throw new ApiError("Could not reach the Disciplr API.", 0, [], undefined, maxRetries + 1);
}

export function classifyCreateError(err: unknown): "rejected" | "unknown" {
  if (
    err instanceof ApiError &&
    err.status >= 400 &&
    err.status < 500 &&
    err.status !== 408 &&
    err.status !== 429
  ) {
    return "rejected";
  }
  return "unknown";
}

/**
 * Builds optional wallet/network headers for `/transactions` requests.
 * Returns `{}` when disconnected, in fixture/demo mode, or when values fail
 * validation. Never log the returned object.
 */
export function walletHeaders(): Record<string, string> {
  if (!isApiEnabled() || isDemoModeActive()) return {};
  const session = getSession();
  if (!session.address || !session.network) return {};

  const headers: Record<string, string> = {};
  const address = session.address.trim();
  if (isValidStellarAddress(address)) {
    headers["x-wallet-address"] = address;
  }
  const networkId = toBackendNetworkId(session.network);
  if (networkId) {
    headers["x-network-id"] = networkId;
  }
  return headers;
}

/**
 * Records an API failure breadcrumb (#1806): endpoint pattern, status and
 * attempt count only - never the full URL, ids or response body.
 */
function recordApiFailureBreadcrumb(path: string, status: number, attempts: number): void {
  const endpoint = normaliseApiEndpoint(path);
  addBreadcrumb({
    kind: "api",
    message: `api ${status === 0 ? "network-error" : status} ${endpoint}`,
    detail: { status, endpoint, attempts },
  });
}

async function request<T>(
  path: string,
  init?: RequestInit & { timeoutMs?: number; responseMode?: "data" | "body"; idempotencyKey?: string },
): Promise<T> {
  const baseUrl = getRawApiBase();
  if (!baseUrl) throw new ApiError("API not configured", 0);
  const { timeoutMs, responseMode = "data", idempotencyKey, ...fetchInit } = init ?? {};
  const callerSignal = fetchInit.signal ?? undefined;

  const buildHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      ...((fetchInit.headers as Record<string, string> | undefined) ?? {}),
    };
    const token = getAccessToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    if (idempotencyKey) {
      headers["Idempotency-Key"] = idempotencyKey;
    }
    return headers;
  };

  const policyOptions: FetchPolicyOptions | undefined =
    timeoutMs !== undefined || idempotencyKey
      ? {
          ...(timeoutMs !== undefined ? { timeoutMs } : {}),
          // A keyed POST may retry once — the server deduplicates via the key.
          allowPostRetry: Boolean(idempotencyKey),
        }
      : undefined;

  const doFetch = async () => {
    return fetchWithPolicy(
      `${baseUrl}${path}`,
      {
        ...fetchInit,
        headers: buildHeaders(),
      },
      policyOptions,
    );
  };

  let res: Response;
  let attempts: number;
  try {
    const result = await doFetch();
    res = result.response;
    attempts = result.attempts;
  } catch (err) {
    if (isAbortError(err, callerSignal)) {
      throw err;
    }
    recordApiFailureBreadcrumb(path, 0, err instanceof ApiError ? err.attempts : 1);
    useConnectivityStore.getState().reportApiFailure(0);
    if (err instanceof ApiError) {
      throw err;
    }
    throw new ApiError("Could not reach the Disciplr API.", 0);
  }

  // On 401, attempt a single transparent refresh (never for /auth/* endpoints).
  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    try {
      await refreshOnce();
    } catch (refreshErr) {
      if (isAbortError(refreshErr, callerSignal)) {
        throw refreshErr;
      }
      clearTokens();
      throw new ApiError("Authentication required.", 401, [], undefined, attempts);
    }
    if (callerSignal?.aborted) {
      throw createAbortError(callerSignal);
    }
    try {
      const retry = await doFetch();
      res = retry.response;
      attempts = retry.attempts;
    } catch (err) {
      if (isAbortError(err, callerSignal)) {
        throw err;
      }
      useConnectivityStore.getState().reportApiFailure(0);
      if (err instanceof ApiError) throw err;
      throw new ApiError("Could not reach the Disciplr API.", 0);
    }
  }

  const rawBody: unknown = await res.json().catch(() => ({}));
  const body = isRecord(rawBody)
    ? (rawBody as { error?: unknown; details?: unknown; data?: T })
    : {};
  if (!res.ok) {
    if (res.status === 401) {
      clearTokens();
    }
    if (res.status >= 500) {
      useConnectivityStore.getState().reportApiFailure(res.status);
    }
    recordApiFailureBreadcrumb(path, res.status, attempts);
    const serverError = typeof body.error === "string" ? body.error : undefined;
    const details = Array.isArray(body.details)
      ? body.details.filter((detail): detail is string => typeof detail === "string")
      : [];
    const rawMessage =
      [serverError, ...details].filter(Boolean).join(": ") || `HTTP ${res.status}`;
    const message =
      res.status === 400 && isWrongNetworkResponse(serverError, rawMessage)
        ? getNetworkMismatchMessage(getSession().network, APP_EXPECTED_NETWORK)
        : rawMessage;
    throw new ApiError(
      message,
      res.status,
      details,
      serverError,
      attempts,
    );
  }
  return (responseMode === "body" ? rawBody : body.data) as T;
}

export type ServerExportStatus =
  | { status: "queued" | "running"; progress?: number }
  | { status: "completed" }
  | { status: "failed" };

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function apiQueueExport(signal?: AbortSignal): Promise<{ jobId: string }> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const raw = await request<unknown>("/exports/me", {
    method: "POST",
    body: "{}",
    credentials: "include",
    ...(signal ? { signal } : {}),
  });
  const jobId = isRecordValue(raw) ? raw.jobId ?? raw.id : undefined;
  if (!isNonEmptyString(jobId)) {
    throw invalidResponseError("/exports/me", ["Expected a non-empty export job id."]);
  }
  return { jobId };
}

export async function apiGetExportStatus(
  jobId: string,
  signal?: AbortSignal,
): Promise<ServerExportStatus> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const endpoint = `/exports/status/${encodeURIComponent(jobId)}`;
  const raw = await request<unknown>(endpoint, {
    credentials: "include",
    ...(signal ? { signal } : {}),
  });
  if (!isRecordValue(raw) || typeof raw.status !== "string") {
    throw invalidResponseError(endpoint, ["Expected an export status."]);
  }

  const status = raw.status.toLowerCase();
  if (status === "queued" || status === "pending") {
    if (raw.progress !== undefined && (typeof raw.progress !== "number" || !Number.isFinite(raw.progress))) {
      throw invalidResponseError(endpoint, ["Export progress must be a finite number."]);
    }
    return {
      status: "queued",
      ...(typeof raw.progress === "number" ? { progress: raw.progress } : {}),
    };
  }
  if (status === "running" || status === "processing") {
    if (raw.progress !== undefined && (typeof raw.progress !== "number" || !Number.isFinite(raw.progress))) {
      throw invalidResponseError(endpoint, ["Export progress must be a finite number."]);
    }
    return {
      status: "running",
      ...(typeof raw.progress === "number" ? { progress: raw.progress } : {}),
    };
  }
  if (status === "completed" || status === "complete" || status === "ready") {
    return { status: "completed" };
  }
  if (status === "failed" || status === "error") {
    return { status: "failed" };
  }
  throw invalidResponseError(endpoint, [`Unrecognised export status "${raw.status}".`]);
}

export async function apiDownloadExport(jobId: string, signal?: AbortSignal): Promise<Blob> {
  const baseUrl = getRawApiBase();
  if (!baseUrl) throw new ApiError("API not configured", 0);
  const endpoint = `/exports/${encodeURIComponent(jobId)}/download`;
  let response: Response;
  let attempts: number;
  try {
    const result = await fetchWithPolicy(
      `${baseUrl}${endpoint}`,
      {
        credentials: "include",
        ...(signal ? { signal } : {}),
      },
    );
    response = result.response;
    attempts = result.attempts;
  } catch (err) {
    if (isAbortError(err, signal)) throw err;
    useConnectivityStore.getState().reportApiFailure(0);
    if (err instanceof ApiError) throw err;
    throw new ApiError("Could not reach the Disciplr API.", 0);
  }

  if (!response.ok) {
    if (response.status >= 500) {
      useConnectivityStore.getState().reportApiFailure(response.status);
    }
    const rawBody: unknown = await response.json().catch(() => ({}));
    const body = isRecordValue(rawBody) ? rawBody : {};
    const serverError = typeof body.error === "string" ? body.error : undefined;
    const details = Array.isArray(body.details)
      ? body.details.filter((detail): detail is string => typeof detail === "string")
      : [];
    throw new ApiError(
      [serverError, ...details].filter(Boolean).join(": ") || `HTTP ${response.status}`,
      response.status,
      details,
      serverError,
      attempts,
    );
  }
  return response.blob();
}

export function apiRequest<T>(
  path: string,
  init?: RequestInit & { timeoutMs?: number },
): Promise<T> {
  return request<T>(path, init);
}

const toTx = (a: ApiActivity): VaultTransaction => ({
  id: a.id,
  type: normalizeActivityType(a.type),
  hash: a.hash,
  timestamp: a.createdAt,
  rawAmount: a.amount,
  amount: parseFiniteAmount(a.amount, 0),
  ...(a.fee != null ? { fee: Number(a.fee) } : {}),
});

export function toVault(v: ApiVault): Vault {
  const amount = parseFiniteAmount(v.amount, 0);
  if (!isFiniteNumericValue(v.amount)) {
    logger.warn(`Invalid vault amount for vault ${v.id}; defaulting to 0`, {
      vaultId: v.id,
      amount: v.amount,
    });
  }
  const rawMilestones = Array.isArray(v.milestones) ? v.milestones : [];
  const milestones: Milestone[] = rawMilestones.map((m) => ({
    id: m.id,
    title: m.title,
    description: `${formatUsdc(parseFiniteAmount(m.amount))} USDC, due ${formatDate(m.dueDate)}`,
    criteria: m.title,
    status: m.status === "completed" ? "validated" : m.status === "failed" ? "failed" : "pending",
    dueDate: m.dueDate,
    ...(m.status === "completed" ? { validatedAt: v.updatedAt || v.createdAt } : {}),
  }));
  const status: VaultStatus = VALID_VAULT_STATUSES.has(v.status)
    ? (v.status as VaultStatus)
    : "active";
  return {
    id: v.id,
    name: v.name || `Vault ${v.id}`,
    rawAmount: v.amount,
    status,
    amount,
    currency: "USDC",
    createdAt: v.createdAt,
    deadline: v.endDate,
    creatorAddress: v.creator,
    verifierAddress: v.verifier,
    successAddress: v.successDestination,
    failureAddress: v.failureDestination,
    contractAddress: v.creator, // settlement is simulated by the API; no per-vault contract yet
    milestones,
    transactions: (Array.isArray(v.activity) ? v.activity : []).map(toTx),
    ...(v.cancelledAt ? { cancelledAt: v.cancelledAt } : {}),
  };
}

/** Sort fields accepted by the backend `GET /vaults` route. */
export type VaultSortBy = "createdAt" | "amount" | "endTimestamp" | "status";
export type VaultSortOrder = "asc" | "desc";

export interface VaultFilter {
  creator?: string;
  status?: string | string[];
  page?: number;
  pageSize?: number;
  sortBy?: VaultSortBy;
  sortOrder?: VaultSortOrder;
}

/** Reduce a status select (single or list) to its non-blank values. */
export function normalizeStatusValues(status?: string | string[]): string[] {
  if (!status) return [];
  const values = Array.isArray(status) ? status : [status];
  return values.filter((value) => value.trim().length > 0);
}

/**
 * Builds `?creator=..&status=..`. A status list is emitted as repeated
 * `status=` params (sorted so the query, and any cache key built from it, is
 * deterministic). Every value is URI-encoded; empty lists/blank values are
 * omitted and no filter yields an empty string.
 */
export function buildVaultQuery(filter?: VaultFilter): string {
  const parts: string[] = [];
  if (filter?.creator) parts.push(`creator=${encodeURIComponent(filter.creator)}`);
  for (const status of normalizeStatusValues(filter?.status).sort()) {
    parts.push(`status=${encodeURIComponent(status)}`);
  }
  if (filter?.page !== undefined) parts.push(`page=${filter.page}`);
  if (filter?.pageSize !== undefined) parts.push(`pageSize=${filter.pageSize}`);
  if (filter?.sortBy) parts.push(`sortBy=${filter.sortBy}`);
  if (filter?.sortOrder) parts.push(`sortOrder=${filter.sortOrder}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

/** Parse vault rows, dropping (and logging) the ones that fail validation. */
function parseVaultRows(raw: unknown[], endpoint: string): Vault[] {
  const vaults: Vault[] = [];
  raw.forEach((item, index) => {
    const parsed = parseApiVault(item);
    if (!parsed.ok) {
      logger.warn("Dropping invalid vault from API response", {
        endpoint,
        index,
        issues: parsed.issues,
      });
      return;
    }
    vaults.push(toVault(parsed.value));
  });
  return vaults;
}

export const apiListVaults = async (
  filter?: VaultFilter,
  signal?: AbortSignal,
): Promise<Vault[]> => {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const endpoint = `/vaults${buildVaultQuery(filter)}`;
  const raw = await request<unknown>(endpoint, signal ? { signal } : undefined);
  if (!Array.isArray(raw)) {
    throw invalidResponseError(endpoint, ["Expected an array of vaults."]);
  }
  return parseVaultRows(raw, endpoint);
};

/** One page of vaults plus the number of vaults matching the filter. */
export interface VaultsPage {
  items: Vault[];
  total: number;
}

function readPageTotal(raw: unknown): number | null {
  if (!isRecord(raw)) return null;
  const pagination = isRecord(raw.pagination) ? raw.pagination : {};
  for (const value of [pagination.total, pagination.totalItems, raw.total, raw.totalCount, raw.totalItems]) {
    const total = typeof value === "string" && value.trim() ? Number(value) : value;
    if (typeof total === "number" && Number.isFinite(total) && total >= 0) return total;
  }
  return null;
}

/** Request one server-paged, server-sorted page of vaults. */
export async function apiListVaultsPage(
  filter: VaultFilter = {},
  signal?: AbortSignal,
): Promise<VaultsPage> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const endpoint = `/vaults${buildVaultQuery(filter)}`;
  const raw = await request<unknown>(endpoint, {
    responseMode: "body",
    ...(signal ? { signal } : {}),
  });
  const rows = Array.isArray(raw)
    ? raw
    : isRecord(raw)
      ? [raw.data, raw.items, raw.vaults].find((value): value is unknown[] => Array.isArray(value))
      : undefined;
  if (!rows) {
    throw invalidResponseError(endpoint, ["Expected a page of vaults."]);
  }
  const items = parseVaultRows(rows, endpoint);
  const total = readPageTotal(raw);
  if (total !== null) return { items, total };

  // No total in the response: fall back to what the rows themselves tell us.
  const pageSize = filter.pageSize ?? rows.length;
  const offset = ((filter.page ?? 1) - 1) * pageSize;
  if (rows.length > pageSize) {
    return { items: items.slice(offset, offset + pageSize), total: items.length };
  }
  return { items, total: offset + rows.length };
}

/** Raw `/transactions` feed (all vaults); callers filter to the vaults they own. */
export const apiListTransactions = (): Promise<ApiActivity[]> => {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  return request<ApiActivity[]>("/transactions", { headers: walletHeaders() });
};

export async function apiGetVault(id: string): Promise<Vault | undefined> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const endpoint = `/vaults/${encodeURIComponent(id)}`;
  try {
    const raw = await request<unknown>(endpoint);
    const parsed = parseApiVault(raw);
    if (!parsed.ok) {
      throw invalidResponseError(endpoint, parsed.issues);
    }
    return toVault(parsed.value);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return undefined;
    throw e;
  }
}

export async function apiCreateVault(input: {
  name: string; amount: number; deadline: string; creator: string; verifier: string;
  successAddress: string; failureAddress: string;
  milestones: { title: string; amount?: string; dueDate?: string }[];
  idempotencyKey?: string;
}): Promise<Vault> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  // All money math in integer stroops to avoid floating-point rounding.
  const totalStroops = usdcToStroops(String(input.amount));
  const n = Math.max(1, input.milestones.length);

  // If the user supplied explicit per-milestone amounts, use them directly.
  // Otherwise fall back to even stroop allocation.
  const anyAmountSet = input.milestones.some((m) => (m.amount ?? "").trim() !== "");
  let milestoneStroops: bigint[];
  if (anyAmountSet) {
    milestoneStroops = input.milestones.map((m) =>
      usdcToStroops((m.amount ?? "").trim() || "0"),
    );
  } else {
    milestoneStroops = allocateStroops(totalStroops, n);
  }

  const start = Date.now();
  const end = new Date(input.deadline).getTime();
  const step = (end - start) / n;

  const v = await request<ApiVault>("/vaults", {
    method: "POST",
    ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
    body: JSON.stringify({
      name: input.name,
      creator: input.creator,
      verifier: input.verifier,
      amount: input.amount,
      endDate: new Date(end).toISOString(),
      successDestination: input.successAddress,
      failureDestination: input.failureAddress,
      milestones: input.milestones.map((m, i) => ({
        title: m.title,
        amount: stroopsToUsdc(milestoneStroops[i] ?? 0n),
        dueDate: m.dueDate && m.dueDate.trim()
          ? new Date(m.dueDate.trim()).toISOString()
          : new Date(start + step * (i + 1)).toISOString(),
      })),
    }),
  });
  const vault = toVault(v);
  verifyCreateIntegrity(
    {
      creator: input.creator,
      verifier: input.verifier,
      amount: input.amount,
      successAddress: input.successAddress,
      failureAddress: input.failureAddress,
    },
    v,
    vault,
  );
  return vault;
}


export async function apiValidateNextMilestone(vault: Vault, actor: string, idempotencyKey?: string): Promise<void> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const next = vault.milestones.find((m) => m.status === "pending");
  if (!next) throw new Error("No pending milestone to validate.");
  await request(`/vaults/${encodeURIComponent(vault.id)}/milestones/${encodeURIComponent(next.id)}/validate`, {
    method: "POST",
    ...(idempotencyKey ? { idempotencyKey } : {}),
    body: JSON.stringify({ verifier: actor }),
  });
}

export async function apiFailVault(vault: Vault, actor: string): Promise<void> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  await request(`/vaults/${encodeURIComponent(vault.id)}/fail`, {
    method: "POST",
    body: JSON.stringify({ verifier: actor }),
  });
}

/**
 * Creator-initiated cancellation (distinct from a verifier failing the vault):
 * the backend returns locked funds to the creator instead of the failure
 * destination.
 */
export async function apiCancelVault(vaultId: string): Promise<void> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  await request(`/vaults/${encodeURIComponent(vaultId)}/cancel`, {
    method: "POST",
  });
}

export async function apiListPendingValidations(): Promise<ValidationTask[]> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const endpoint = "/vaults";
  const raw = await request<unknown>(endpoint);
  if (!Array.isArray(raw)) {
    throw invalidResponseError(endpoint, ["Expected an array of vaults."]);
  }
  const vaults: ApiVault[] = [];
  raw.forEach((item, index) => {
    const parsed = parseApiVault(item);
    if (!parsed.ok) {
      logger.warn("Dropping invalid vault from verifier queue response", {
        endpoint,
        index,
        issues: parsed.issues,
      });
      return;
    }
    vaults.push(parsed.value);
  });
  return mapApiVaultsToValidationTasks(vaults);
}

export async function apiListValidationHistory(verifier: string): Promise<ValidationTask[]> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const endpoint = "/vaults";
  const [raw, activity] = await Promise.all([
    request<unknown>(endpoint),
    apiListActivity(),
  ]);
  if (!Array.isArray(raw)) {
    throw invalidResponseError(endpoint, ["Expected an array of vaults."]);
  }
  const vaults: ApiVault[] = [];
  raw.forEach((item, index) => {
    const parsed = parseApiVault(item);
    if (!parsed.ok) {
      logger.warn("Dropping invalid vault from validation history response", {
        endpoint,
        index,
        issues: parsed.issues,
      });
      return;
    }
    vaults.push(parsed.value);
  });
  return mapApiVaultsToValidationHistory(vaults, activity, verifier);
}

export interface ApiMilestoneApprovalStatus {
  approvedCount: number;
  approvalThreshold: number;
  isApproved: boolean;
  approvals: string[];
}

export function parseApprovalStatus(
  raw: unknown,
): ParseResult<ApiMilestoneApprovalStatus> {
  if (!isRecord(raw)) {
    return { ok: false, issues: ["Approval status response must be an object."] };
  }
  const payload = isRecord(raw.approvalStatus) ? raw.approvalStatus : raw;
  const issues: string[] = [];

  const approvedCount = payload.approvedCount;
  const approvalThreshold = payload.approvalThreshold;
  const isApproved = payload.isApproved;
  const approvals = payload.approvals;

  if (typeof approvedCount !== "number" || !Number.isFinite(approvedCount)) {
    issues.push("approvedCount must be a finite number.");
  }
  if (typeof approvalThreshold !== "number" || !Number.isFinite(approvalThreshold)) {
    issues.push("approvalThreshold must be a finite number.");
  }
  if (typeof isApproved !== "boolean") {
    issues.push("isApproved must be a boolean.");
  }
  if (!Array.isArray(approvals)) {
    issues.push("approvals must be an array.");
  } else if (approvals.some((item) => typeof item !== "string")) {
    issues.push("approvals must contain only address strings.");
  }

  if (issues.length > 0) return { ok: false, issues };

  return {
    ok: true,
    value: {
      approvedCount: approvedCount as number,
      approvalThreshold: approvalThreshold as number,
      isApproved: isApproved as boolean,
      approvals: approvals as string[],
    },
  };
}

export async function apiGetApprovalStatus(
  vaultId: string,
  milestoneId: string,
): Promise<ApiMilestoneApprovalStatus> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const endpoint = `/vaults/${encodeURIComponent(vaultId)}/milestones/${encodeURIComponent(milestoneId)}/approval-status`;
  const raw = await request<unknown>(endpoint);
  const parsed = parseApprovalStatus(raw);
  if (!parsed.ok) {
    throw invalidResponseError(endpoint, parsed.issues);
  }
  return parsed.value;
}

export interface ApproveMilestoneInput {
  vaultId: string;
  milestoneId: string;
  verifier?: string;
}

export interface ApproveMilestoneResult {
  alreadyApproved: boolean;
}

export async function apiApproveMilestone(
  input: ApproveMilestoneInput,
): Promise<ApproveMilestoneResult> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  if (!input.vaultId || !input.milestoneId) {
    throw new ApiError("Approval is missing API identifiers.", 0);
  }
  const endpoint = `/vaults/${encodeURIComponent(input.vaultId)}/milestones/${encodeURIComponent(input.milestoneId)}/approve`;
  try {
    await request(endpoint, {
      method: "POST",
      body: JSON.stringify({ verifier: input.verifier ?? "" }),
    });
    return { alreadyApproved: false };
  } catch (error) {
    // A repeated approval is idempotent: treat 409 already-approved as success.
    if (error instanceof ApiError && error.status === 409) {
      return { alreadyApproved: true };
    }
    throw error;
  }
}

export type ValidationDecision = "approve" | "reject";

export interface SubmitValidationInput {
  id: string;
  vaultId: string;
  milestoneId: string;
  decision: ValidationDecision;
  notes?: string;
  verifier?: string;
  /** Idempotency key for deduplication on the backend. */
  idempotencyKey?: string;
}

export async function apiSubmitValidation(input: SubmitValidationInput): Promise<void> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  if (!input.vaultId || !input.milestoneId) {
    throw new ApiError("Validation is missing API identifiers.", 0);
  }
  const endpoint =
    input.decision === "approve"
      ? `/vaults/${encodeURIComponent(input.vaultId)}/milestones/${encodeURIComponent(input.milestoneId)}/validate`
      : `/vaults/${encodeURIComponent(input.vaultId)}/fail`;
  await request(endpoint, {
    method: "POST",
    ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
    body: JSON.stringify({
      verifier: input.verifier ?? "",
      ...(input.notes ? { notes: input.notes } : {}),
      ...(input.decision === "reject" ? { reason: input.notes ?? "" } : {}),
    }),
  });
}

/** Maximum number of items allowed in a single bulk verification call. */
export const MAX_BATCH_SIZE = 100;

/** How long to wait (ms) before retrying a 400 "bulk already in progress" response. */
export const BULK_RETRY_DELAY_MS = 1_500;

export interface BulkVerificationItem {
  vaultId: string;
  milestoneId: string;
  decision: ValidationDecision;
  notes?: string;
  verifier?: string;
}

export interface BulkVerificationItemResult {
  milestoneId: string;
  ok: boolean;
  error?: string;
}

/** Parsed per-item result from the backend bulk response. */
export function parseBulkVerificationResult(
  raw: unknown,
): BulkVerificationItemResult | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.milestoneId !== "string" || !r.milestoneId) return null;
  return {
    milestoneId: r.milestoneId,
    ok: r.ok === true,
    error: typeof r.error === "string" && r.error ? r.error : undefined,
  };
}

/**
 * POST /verifications/bulk with a single chunk (≤ MAX_BATCH_SIZE items).
 *
 * On a 400 "bulk already in progress" response, waits BULK_RETRY_DELAY_MS
 * then retries once. Any other error propagates immediately.
 *
 * Returns per-item results keyed by milestoneId. Items missing from the
 * response are treated as failures.
 */
export async function apiSubmitBulkVerifications(
  items: BulkVerificationItem[],
  sleep: (ms: number) => Promise<void> = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<BulkVerificationItemResult[]> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  if (items.length === 0) return [];
  if (items.length > MAX_BATCH_SIZE) {
    throw new RangeError(
      `Bulk verification chunk exceeds MAX_BATCH_SIZE (${MAX_BATCH_SIZE}). Got ${items.length}.`,
    );
  }

  const doPost = () =>
    request<unknown>("/verifications/bulk", {
      method: "POST",
      body: JSON.stringify({ items }),
    });

  let rawResult: unknown;
  try {
    rawResult = await doPost();
  } catch (err) {
    // Backend returns 400 when a concurrent bulk call is already in flight
    // from the same verifier. Retry once after a brief delay.
    if (err instanceof ApiError && err.status === 400) {
      await sleep(BULK_RETRY_DELAY_MS);
      rawResult = await doPost(); // propagates if it fails again
    } else {
      throw err;
    }
  }

  // Normalise the response — backend may wrap in { data: [...] }.
  const rawItems: unknown[] = Array.isArray(rawResult)
    ? rawResult
    : Array.isArray((rawResult as Record<string, unknown> | null)?.["data"])
      ? ((rawResult as Record<string, unknown>)["data"] as unknown[])
      : [];

  return rawItems
    .map(parseBulkVerificationResult)
    .filter((r): r is BulkVerificationItemResult => r !== null);
}

export interface ListActivityOptions {
  vaultId?: string;
}

export async function apiListActivity(options: ListActivityOptions = {}): Promise<VaultActivityRecord[]> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const query = options.vaultId ? `?vaultId=${encodeURIComponent(options.vaultId)}` : "";
  const txEndpoint = `/transactions${query}`;
  const [rawActs, rawVaults] = await Promise.all([
    request<unknown>(txEndpoint, { headers: walletHeaders() }),
    request<unknown>("/vaults"),
  ]);
  if (!Array.isArray(rawActs)) {
    throw invalidResponseError(txEndpoint, ["Expected an array of activities."]);
  }
  if (!Array.isArray(rawVaults)) {
    throw invalidResponseError("/vaults", ["Expected an array of vaults."]);
  }

  const vaults: ApiVault[] = [];
  rawVaults.forEach((item, index) => {
    const parsed = parseApiVault(item);
    if (!parsed.ok) {
      logger.warn("Dropping invalid vault from /vaults response in apiListActivity", {
        index,
        issues: parsed.issues,
      });
      return;
    }
    vaults.push(parsed.value);
  });

  const acts: ApiActivity[] = [];
  rawActs.forEach((item, index) => {
    const parsed = parseApiActivity(item);
    if (!parsed.ok) {
      logger.warn("Dropping invalid activity from API response", {
        endpoint: txEndpoint,
        index,
        issues: parsed.issues,
      });
      return;
    }
    acts.push(parsed.value);
  });

  const names = new Map(vaults.map((v) => [v.id, v] as const));
  return acts.map((a) => {
    const v = names.get(a.vaultId);
    const ts = new Date(a.createdAt);
    const normalizedType = normalizeActivityType(a.type);
    return {
      id: a.id,
      type: normalizedType,
      vaultId: a.vaultId,
      vault: v ? v.name || a.vaultId : a.vaultId,
      amount: parseFiniteAmount(a.amount, 0),
      amountExact: a.amount,
      fee: a.fee == null ? null : parseFiniteAmount(a.fee, 0),
      ...(a.fee != null ? { feeExact: String(a.fee) } : {}),
      block: 0,
      hash: a.hash,
      status: normalizeActivityStatus(a.status),
      from: v?.creator ?? "",
      to: normalizedType === "redirect" ? (v ? v.failureDestination ?? "" : "") : (v ? v.successDestination ?? "" : ""),
      timestamp: ts,
      memo: a.memo,
    };
  });
}

export interface ApiStats {
  totalVaults: number; active: number; completed: number; failed: number;
  totalLocked: number; totalReleased: number; totalRedirected: number; successRate: number | null;
}

export function parseApiStats(raw: unknown): ParseResult<ApiStats> {
  if (!isRecord(raw)) {
    return { ok: false, issues: ["Stats must be an object."] };
  }
  const issues: string[] = [];
  const numericFields = [
    "totalVaults",
    "active",
    "completed",
    "failed",
    "totalLocked",
    "totalReleased",
    "totalRedirected",
  ] as const;

  for (const field of numericFields) {
    if (typeof raw[field] !== "number" || !Number.isFinite(raw[field])) {
      issues.push(`Stats ${field} must be a finite number.`);
    }
  }

  if (
    raw.successRate !== null &&
    (typeof raw.successRate !== "number" || !Number.isFinite(raw.successRate))
  ) {
    issues.push("Stats successRate must be a finite number or null.");
  }

  if (issues.length > 0) return { ok: false, issues };

  return {
    ok: true,
    value: {
      totalVaults: raw.totalVaults as number,
      active: raw.active as number,
      completed: raw.completed as number,
      failed: raw.failed as number,
      totalLocked: raw.totalLocked as number,
      totalReleased: raw.totalReleased as number,
      totalRedirected: raw.totalRedirected as number,
      successRate: raw.successRate as number | null,
    },
  };
}

export function isApiStats(raw: unknown): raw is ApiStats {
  return parseApiStats(raw).ok;
}

export async function apiStats(creator?: string): Promise<ApiStats> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const endpoint = `/stats${buildVaultQuery({ creator })}`;
  const raw = await request<unknown>(endpoint);
  const parsed = parseApiStats(raw);
  if (!parsed.ok) {
    throw invalidResponseError(endpoint, parsed.issues);
  }
  return parsed.value;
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

export const API_SCOPES = ["analytics:read", "vaults:read", "vaults:write"] as const;
export type ApiScope = (typeof API_SCOPES)[number];
export type ApiKeyStatus = "active" | "revoked";

export interface ApiKeyRecord {
  id: string;
  label: string;
  scopes: ApiScope[];
  createdAt: string;
  lastUsedAt: string | null;
  status: ApiKeyStatus;
  prefix?: string;
}

export interface ApiKeyWithSecret {
  apiKey: ApiKeyRecord;
  secret: string;
}

const API_SCOPE_SET = new Set<string>(API_SCOPES);

function isApiScope(value: unknown): value is ApiScope {
  return typeof value === "string" && API_SCOPE_SET.has(value);
}

export function parseApiKeyRecord(raw: unknown): ParseResult<ApiKeyRecord> {
  if (!isRecord(raw)) {
    return { ok: false, issues: ["API key record must be an object."] };
  }
  const issues: string[] = [];
  const id = typeof raw.id === "string" && raw.id.trim() ? raw.id : null;
  if (!id) issues.push("id must be a non-empty string.");

  const label = typeof raw.label === "string" ? raw.label : null;
  if (label === null) issues.push("label must be a string.");

  if (!Array.isArray(raw.scopes)) {
    issues.push("scopes must be an array.");
  }
  const scopes = Array.isArray(raw.scopes) ? raw.scopes.filter(isApiScope) : [];

  const createdAt = typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : null;
  if (!createdAt) issues.push("createdAt must be a non-empty string.");

  const lastUsedAt =
    raw.lastUsedAt === null || raw.lastUsedAt === undefined
      ? null
      : typeof raw.lastUsedAt === "string"
        ? raw.lastUsedAt
        : null;

  let status: ApiKeyStatus = "active";
  if (raw.status === "revoked" || raw.revokedAt != null || raw.revoked === true) {
    status = "revoked";
  } else if (raw.status !== undefined && raw.status !== "active") {
    issues.push("status must be 'active' or 'revoked'.");
  }

  if (issues.length > 0 || !id || label === null || !createdAt) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    value: {
      id,
      label,
      scopes,
      createdAt,
      lastUsedAt,
      status,
      ...(typeof raw.prefix === "string" ? { prefix: raw.prefix } : {}),
    },
  };
}

export function parseApiKeyList(raw: unknown): ParseResult<ApiKeyRecord[]> {
  const list = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.apiKeys)
      ? raw.apiKeys
      : isRecord(raw) && Array.isArray(raw.keys)
        ? raw.keys
        : isRecord(raw) && Array.isArray(raw.data)
          ? raw.data
          : null;

  if (!list) {
    return { ok: false, issues: ["API keys response must be an array or contain apiKeys/keys/data array."] };
  }

  const parsed: ApiKeyRecord[] = [];
  for (let i = 0; i < list.length; i++) {
    const item = parseApiKeyRecord(list[i]);
    if (!item.ok) {
      return { ok: false, issues: item.issues.map((issue) => `[${i}] ${issue}`) };
    }
    parsed.push(item.value);
  }
  return { ok: true, value: parsed };
}

export function parseApiKeyWithSecret(raw: unknown): ParseResult<ApiKeyWithSecret> {
  if (!isRecord(raw)) {
    return { ok: false, issues: ["API key secret response must be an object."] };
  }

  const secret =
    typeof raw.secret === "string" && raw.secret.length > 0
      ? raw.secret
      : typeof raw.plaintextSecret === "string" && raw.plaintextSecret.length > 0
        ? raw.plaintextSecret
        : typeof raw.key === "string" && raw.key.length > 0
          ? raw.key
          : null;

  if (!secret) {
    return { ok: false, issues: ["Response must include a non-empty plaintext secret."] };
  }

  const keyCandidate = isRecord(raw.apiKey) ? raw.apiKey : isRecord(raw.keyRecord) ? raw.keyRecord : raw;
  const parsedKey = parseApiKeyRecord(keyCandidate);
  if (!parsedKey.ok) {
    return { ok: false, issues: parsedKey.issues };
  }

  return {
    ok: true,
    value: {
      apiKey: parsedKey.value,
      secret,
    },
  };
}

export async function apiListApiKeys(signal?: AbortSignal): Promise<ApiKeyRecord[]> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const endpoint = "/api/api-keys";
  const raw = await request<unknown>(endpoint, { method: "GET", signal, responseMode: "body" });
  const parsed = parseApiKeyList(raw);
  if (!parsed.ok) throw invalidResponseError(endpoint, parsed.issues);
  return parsed.value;
}

export async function apiCreateApiKey(
  input: { label: string; scopes: ApiScope[] },
  signal?: AbortSignal,
): Promise<ApiKeyWithSecret> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const endpoint = "/api/api-keys";
  const raw = await request<unknown>(endpoint, {
    method: "POST",
    body: JSON.stringify(input),
    signal,
    responseMode: "body",
  });
  const parsed = parseApiKeyWithSecret(raw);
  if (!parsed.ok) throw invalidResponseError(endpoint, parsed.issues);
  return parsed.value;
}

export async function apiRotateApiKey(id: string, signal?: AbortSignal): Promise<ApiKeyWithSecret> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const endpoint = `/api/api-keys/${encodeURIComponent(id)}/rotate`;
  const raw = await request<unknown>(endpoint, {
    method: "POST",
    signal,
    responseMode: "body",
  });
  const parsed = parseApiKeyWithSecret(raw);
  if (!parsed.ok) throw invalidResponseError(endpoint, parsed.issues);
  return parsed.value;
}

export async function apiRevokeApiKey(id: string, signal?: AbortSignal): Promise<ApiKeyRecord> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const endpoint = `/api/api-keys/${encodeURIComponent(id)}/revoke`;
  const raw = await request<unknown>(endpoint, {
    method: "POST",
    signal,
    responseMode: "body",
  });
  const candidate = isRecord(raw) && isRecord(raw.apiKey) ? raw.apiKey : raw;
  const parsed = parseApiKeyRecord(candidate);
  if (!parsed.ok) throw invalidResponseError(endpoint, parsed.issues);
  return parsed.value;
}
