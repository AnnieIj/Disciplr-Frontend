// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useWalletWatcher } from '../useWalletWatcher';

const freighter = vi.hoisted(() => {
  const instances: Array<any> = [];
  class FakeWatchWalletChanges {
    cb: any = null;
    watch = vi.fn((cb: any) => { this.cb = cb; return {}; });
    stop = vi.fn();
    constructor(_ms?: number) { instances.push(this); }
  }
  return { FakeWatchWalletChanges, instances };
});

vi.mock('@stellar/freighter-api', () => ({
  WatchWalletChanges: freighter.FakeWatchWalletChanges,
}));

describe('useWalletWatcher', () => {
  beforeEach(() => {
    freighter.instances.length = 0;
    vi.clearAllMocks();
  });

  it('reports address/network changes and stops on unmount', () => {
    const onAccountChange = vi.fn();
    const { unmount } = renderHook(() =>
      useWalletWatcher({ enabled: true, onAccountChange, initialAddress: 'GOLD', initialNetwork: 'TESTNET' }),
    );
    const w = freighter.instances[0];
    expect(w).toBeTruthy();

    w.cb({ address: 'GNEW', network: 'TESTNET' });
    expect(onAccountChange).toHaveBeenCalledWith('GNEW', 'TESTNET');

    unmount();
    expect(w.stop).toHaveBeenCalled();
  });
});
