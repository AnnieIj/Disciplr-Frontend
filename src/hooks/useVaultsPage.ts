/**
 * Abortable one-page vaults fetch.
 *
 * `useVaultsPage` re-runs the loader whenever the derived filter key changes.
 * Each run gets its own AbortController: the previous in-flight request is
 * aborted and its result ignored, so a slow response for an old sort or page
 * can never overwrite the state of the current one. Successful loads also
 * schedule an idle prefetch of the next page so paging forward is instant.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { VaultFilter } from '../services/api';
import { buildVaultQuery } from '../services/api';
import type { VaultsPage } from '../services/vaultService';
import type { Vault } from '../types/vault';

export type VaultsPageStatus = 'loading' | 'empty' | 'data' | 'error';

export interface VaultsPageState {
  items: Vault[];
  total: number;
  status: VaultsPageStatus;
  /** Message of the last failed load, or null. */
  error: string | null;
  retry: () => void;
}

export type VaultsPageLoader = (
  filter: VaultFilter,
  signal: AbortSignal,
) => Promise<VaultsPage>;

function filterKey(filter: VaultFilter): string {
  return buildVaultQuery(filter);
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function scheduleIdle(callback: () => void): void {
  const scope = window as Window & {
    requestIdleCallback?: (cb: () => void) => number;
  };
  if (typeof scope.requestIdleCallback === 'function') {
    scope.requestIdleCallback(callback);
  }
}

export function useVaultsPage(
  loader: VaultsPageLoader,
  filter: VaultFilter,
  pageSize: number,
  enabled = true,
): VaultsPageState {
  const [items, setItems] = useState<Vault[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<VaultsPageStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  // Query the state above belongs to; anything else is still loading.
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  // Keep the latest loader without re-running the effect on its identity.
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const key = useMemo(() => filterKey(filter), [filter]);
  const prefetchRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let stale = false;
    // Cancel any idle prefetch that belonged to the previous query.
    prefetchRef.current?.abort();
    prefetchRef.current = null;

    setStatus('loading');
    setError(null);
    loaderRef
      .current(filter, controller.signal)
      .then((page) => {
        if (stale || controller.signal.aborted) return;
        setItems(page.items);
        setTotal(page.total);
        setSettledKey(key);
        setStatus(page.items.length === 0 ? 'empty' : 'data');

        const pageCount = Math.max(1, Math.ceil(page.total / Math.max(1, pageSize)));
        const currentPage = filter.page ?? 1;
        if (currentPage < pageCount) {
          scheduleIdle(() => {
            if (stale || controller.signal.aborted) return;
            const prefetchController = new AbortController();
            prefetchRef.current = prefetchController;
            loaderRef
              .current(
                { ...filter, page: currentPage + 1 },
                prefetchController.signal,
              )
              .catch(() => {
                /* prefetch is best-effort; ignore failures */
              });
          });
        }
      })
      .catch((cause: unknown) => {
        if (stale || isAbortError(cause)) return;
        setError(cause instanceof Error ? cause.message : 'Could not load vaults.');
        setSettledKey(key);
        setStatus('error');
      });

    return () => {
      stale = true;
      controller.abort();
      prefetchRef.current?.abort();
      prefetchRef.current = null;
    };
    // `key` captures every query param; `retryCount` covers explicit retries.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, retryCount, pageSize, enabled]);

  const retry = useCallback(() => setRetryCount((count) => count + 1), []);

  const settled = settledKey === key;
  return {
    items,
    total,
    status: settled ? status : 'loading',
    error: settled ? error : null,
    retry,
  };
}
