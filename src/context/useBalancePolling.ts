/**
 * useBalancePolling
 *
 * Encapsulates the 30-second USDC balance refresh interval.
 * - Pauses when the tab is hidden (saves Horizon requests).
 * - Resumes immediately on visibilitychange → visible.
 * - Cleans up on unmount or when disabled.
 */

import { useEffect, useRef } from 'react';
import { BALANCE_REFRESH_INTERVAL } from './WalletContext';

export interface UseBalancePollingOptions {
  /** Whether polling is active. */
  enabled: boolean;
  /** Called on each tick when the tab is visible. */
  onTick: () => void;
  /** Poll interval in ms. Defaults to BALANCE_REFRESH_INTERVAL. */
  intervalMs?: number;
}

export function useBalancePolling({
  enabled,
  onTick,
  intervalMs,
}: UseBalancePollingOptions): void {
  const onTickRef = useRef(onTick);
  useEffect(() => {
    onTickRef.current = onTick;
  });

  useEffect(() => {
    if (!enabled) return;

    const tick = () => {
      if (document.hidden) return;
      onTickRef.current();
    };

    const id = setInterval(tick, intervalMs ?? BALANCE_REFRESH_INTERVAL);
    const onVisibilityChange = () => {
      if (!document.hidden) onTickRef.current();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [enabled, intervalMs]);
}
