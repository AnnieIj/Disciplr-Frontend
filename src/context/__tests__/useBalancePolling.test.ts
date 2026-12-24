// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useBalancePolling } from '../useBalancePolling';

describe('useBalancePolling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  it('ticks on interval and pauses when tab hidden', () => {
    const onTick = vi.fn();
    renderHook(() => useBalancePolling({ enabled: true, onTick, intervalMs: 1000 }));

    act(() => { vi.advanceTimersByTime(1000); });
    expect(onTick).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    act(() => { vi.advanceTimersByTime(2000); });
    expect(onTick).toHaveBeenCalledTimes(1); // paused

    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(onTick).toHaveBeenCalledTimes(2); // resumed immediately
  });

  it('does nothing when disabled', () => {
    const onTick = vi.fn();
    renderHook(() => useBalancePolling({ enabled: false, onTick, intervalMs: 1000 }));
    act(() => { vi.advanceTimersByTime(3000); });
    expect(onTick).not.toHaveBeenCalled();
  });
});
