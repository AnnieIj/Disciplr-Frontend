/**
 * useWalletWatcher
 *
 * Watches Freighter for account/network changes using the WatchWalletChanges
 * utility. Replaces the old ACCOUNT_POLL_INTERVAL polling loop.
 * - Only active when enabled (not in demo mode, wallet connected).
 * - Stops automatically on unmount or when disabled.
 */

import { useEffect, useRef } from 'react';
import { WatchWalletChanges } from '@stellar/freighter-api';
import { WALLET_WATCH_INTERVAL } from './WalletContext';

export interface UseWalletWatcherOptions {
  /** Whether the watcher is active (should be false in demo mode). */
  enabled: boolean;
  /** Poll interval in ms. Defaults to WALLET_WATCH_INTERVAL. */
  intervalMs?: number;
  /** Initial known address/network to avoid firing on first unchanged observation. */
  initialAddress?: string | null;
  initialNetwork?: string | null;
  /** Called when the address or network changes. */
  onAccountChange: (address: string, network: string) => void;
}

export function useWalletWatcher({
  enabled,
  intervalMs,
  initialAddress = null,
  initialNetwork = null,
  onAccountChange,
}: UseWalletWatcherOptions): void {
  // Keep a stable ref to the callback so the watcher doesn't restart on every render.
  const callbackRef = useRef(onAccountChange);
  useEffect(() => {
    callbackRef.current = onAccountChange;
  });

  const initialAddressRef = useRef(initialAddress);
  const initialNetworkRef = useRef(initialNetwork);
  useEffect(() => {
    initialAddressRef.current = initialAddress;
    initialNetworkRef.current = initialNetwork;
  }, [initialAddress, initialNetwork]);

  useEffect(() => {
    if (!enabled) return;

    const watcher = new WatchWalletChanges(intervalMs ?? WALLET_WATCH_INTERVAL);
    let lastAddress: string | null = initialAddressRef.current;
    let lastNetwork: string | null = initialNetworkRef.current;

    watcher.watch((result) => {
      if (!result?.address) return;
      const addressChanged = result.address !== lastAddress;
      const networkChanged = result.network !== lastNetwork;
      if (!addressChanged && !networkChanged) return;
      lastAddress = result.address;
      lastNetwork = result.network ?? lastNetwork;
      callbackRef.current(result.address, result.network);
    });

    return () => {
      watcher.stop();
    };
  }, [enabled, intervalMs]);
}
