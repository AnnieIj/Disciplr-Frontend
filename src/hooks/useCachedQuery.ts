/**
 * useCachedQuery.ts
 *
 * React hook over the service-layer query cache (`src/services/queryCache.ts`):
 * stale-while-revalidate reads via `cached()`, live updates via `subscribe()`,
 * and revalidation on window focus / tab visibility / connectivity recovery.
 *
 * Behavior:
 * - Subscribes to `key`; when another mounted view (or a mutation calling
 *   `invalidateVaultCaches`) invalidates or revalidates that key, this hook
 *   re-renders with the new data — or refetches when the entry was dropped.
 * - Focus/visibility/recovery revalidation is throttled to at most once per
 *   `focusThrottleMs` (default 30s) per key across all mounted consumers.
 * - Changing `key` (e.g. a wallet switch in the caller) drops the previous
 *   key's data immediately, unless `keepPreviousData` is set (paginated keys).
 * - No state updates after unmount: every async completion is guarded by a
 *   mounted + generation check, and listeners are removed on cleanup.
 * - Works in offline fixture mode: `enabled` gating is the caller's; the hook
 *   itself only talks to the in-memory cache and the supplied fetcher.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { cached, peek, subscribe } from "../services/queryCache";
import { useOnRecovered } from "./useOnRecovered";

export const FOCUS_REVALIDATE_THROTTLE_MS = 30_000;

const lastFocusRevalidationAt = new Map<string, number>();

export type CachedQueryStatus = "pending" | "success" | "error";

export interface CachedQueryOptions {
  /** Skip fetching (and drop to pending) when false. Defaults to true. */
  enabled?: boolean;
  /** Forwarded to the cache: entries younger than this are served fresh. */
  staleMs?: number;
  /** Keep showing the previous key's data while the new key loads. */
  keepPreviousData?: boolean;
  /** Minimum interval between focus-triggered revalidations, per key. */
  focusThrottleMs?: number;
}

export interface CachedQueryResult<T> {
  data: T | undefined;
  error: Error | null;
  status: CachedQueryStatus;
  /** True when the held data is at least `staleMs` old (or kept from a previous key). */
  isStale: boolean;
  /** Force a refetch of the current key, bypassing freshness. */
  refetch: () => Promise<void>;
}

interface QueryState<T> {
  key: string | null;
  status: CachedQueryStatus;
  data: T | undefined;
  error: Error | null;
  fetchedAt: number | null;
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

export function useCachedQuery<T>(
  key: string | null | undefined,
  fetcher: () => Promise<T>,
  options: CachedQueryOptions = {},
): CachedQueryResult<T> {
  const enabled = options.enabled ?? true;
  const staleMs = options.staleMs ?? 15_000;
  const keepPreviousData = options.keepPreviousData ?? false;
  const focusThrottleMs = options.focusThrottleMs ?? FOCUS_REVALIDATE_THROTTLE_MS;

  const activeKey = enabled && key ? key : null;

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const mountedRef = useRef(true);
  const keyRef = useRef<string | null>(null);
  const sequenceRef = useRef(0);
  const focusRevalidationRef = useRef<(() => void) | null>(null);

  const [state, setState] = useState<QueryState<T>>({
    key: null,
    status: "pending",
    data: undefined,
    error: null,
    fetchedAt: null,
  });

  const fetchForKey = useCallback(
    async (fetchKey: string, force: boolean): Promise<void> => {
      const sequence = ++sequenceRef.current;
      if (mountedRef.current && keyRef.current === fetchKey) {
        setState((prev) =>
          prev.key === fetchKey
            ? { ...prev, status: prev.data !== undefined ? prev.status : "pending", error: null }
            : prev,
        );
      }
      try {
        const data = await cached(fetchKey, () => fetcherRef.current(), { staleMs, force });
        if (!mountedRef.current || sequenceRef.current !== sequence) return;
        const entry = peek<T>(fetchKey);
        setState((prev) =>
          prev.key === fetchKey
            ? {
                key: fetchKey,
                status: "success",
                data: entry ? entry.data : data,
                error: null,
                fetchedAt: entry ? entry.at : Date.now(),
              }
            : prev,
        );
      } catch (error) {
        if (!mountedRef.current || sequenceRef.current !== sequence) return;
        setState((prev) =>
          prev.key === fetchKey
            ? {
                ...prev,
                status: prev.data !== undefined ? "success" : "error",
                error: toError(error),
              }
            : prev,
        );
      }
    },
    [staleMs],
  );

  const refetch = useCallback(async (): Promise<void> => {
    const currentKey = keyRef.current;
    if (currentKey) {
      await fetchForKey(currentKey, true);
    }
  }, [fetchForKey]);

  // Connectivity recovery revalidates through the same throttled path as focus.
  useOnRecovered(
    useCallback(() => {
      focusRevalidationRef.current?.();
    }, []),
  );

  useEffect(() => {
    mountedRef.current = true;

    if (!activeKey) {
      keyRef.current = null;
      sequenceRef.current += 1;
      setState({ key: null, status: "pending", data: undefined, error: null, fetchedAt: null });
      return () => {
        mountedRef.current = false;
      };
    }

    keyRef.current = activeKey;
    setState((prev) =>
      keepPreviousData && prev.data !== undefined && prev.key !== activeKey
        ? { key: activeKey, status: "pending", data: prev.data, error: null, fetchedAt: prev.fetchedAt }
        : { key: activeKey, status: "pending", data: undefined, error: null, fetchedAt: null },
    );

    const unsubscribe = subscribe(activeKey, () => {
      if (!mountedRef.current || keyRef.current !== activeKey) return;
      const entry = peek<T>(activeKey);
      if (entry) {
        setState((prev) =>
          prev.key === activeKey && (prev.fetchedAt !== entry.at || prev.data !== entry.data)
            ? { key: activeKey, status: "success", data: entry.data, error: null, fetchedAt: entry.at }
            : prev,
        );
      } else {
        // Invalidated elsewhere: the cached entry is gone, so refetch.
        void fetchForKey(activeKey, false);
      }
    });

    const requestFocusRevalidation = () => {
      if (!mountedRef.current || keyRef.current !== activeKey) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const now = Date.now();
      const last = lastFocusRevalidationAt.get(activeKey) ?? Number.NEGATIVE_INFINITY;
      if (now - last < focusThrottleMs) return;
      lastFocusRevalidationAt.set(activeKey, now);
      void fetchForKey(activeKey, true);
    };
    focusRevalidationRef.current = requestFocusRevalidation;

    const onFocus = () => requestFocusRevalidation();
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") requestFocusRevalidation();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);

    void fetchForKey(activeKey, false);

    return () => {
      mountedRef.current = false;
      sequenceRef.current += 1;
      if (focusRevalidationRef.current === requestFocusRevalidation) {
        focusRevalidationRef.current = null;
      }
      unsubscribe();
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [activeKey, fetchForKey, focusThrottleMs, keepPreviousData]);

  const keyChanged = state.key !== activeKey;
  const data = keyChanged && !keepPreviousData ? undefined : state.data;
  const status: CachedQueryStatus = keyChanged ? "pending" : state.status;
  const isStale =
    data !== undefined &&
    (keyChanged || state.fetchedAt === null || Date.now() - state.fetchedAt >= staleMs);

  return { data, error: keyChanged ? null : state.error, status, isStale, refetch };
}
