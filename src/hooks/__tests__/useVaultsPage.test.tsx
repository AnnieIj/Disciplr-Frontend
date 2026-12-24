import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { useVaultsPage } from '../useVaultsPage';
import type { VaultsPageState, VaultsPageLoader } from '../useVaultsPage';
import type { VaultFilter } from '../../services/api';
import type { VaultsPage } from '../../services/vaultService';
import type { Vault } from '../../types/vault';

interface Deferred {
  promise: Promise<VaultsPage>;
  resolve: (page: VaultsPage) => void;
}

function deferredPage(): Deferred {
  let resolve!: (page: VaultsPage) => void;
  const promise = new Promise<VaultsPage>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function vault(id: string): Vault {
  return {
    id,
    name: `Vault ${id}`,
    amount: 100,
    currency: 'USDC',
    status: 'active',
    deadline: '2025-01-01T00:00:00Z',
  } as Vault;
}

function asLoader(loader: unknown): VaultsPageLoader {
  return loader as VaultsPageLoader;
}

describe('useVaultsPage', () => {
  test('loads one page and reports the server total', async () => {
    const loader = vi
      .fn()
      .mockResolvedValue({ items: [vault('a'), vault('b')], total: 40 });
    const holder: { current: VaultsPageState | null } = { current: null };

    function Probe() {
      holder.current = useVaultsPage(asLoader(loader), { page: 1, pageSize: 12 }, 12);
      return <span data-testid="status">{holder.current.status}</span>;
    }

    render(<Probe />);
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('data'));
    expect(holder.current?.items.map((item) => item.id)).toEqual(['a', 'b']);
    expect(holder.current?.total).toBe(40);
  });

  test('changing the filter aborts the previous request and drops its late response', async () => {
    const first = deferredPage();
    const second = deferredPage();
    const loader = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    function Probe({ filter }: { filter: VaultFilter }) {
      const state = useVaultsPage(asLoader(loader), filter, 12);
      return (
        <div>
          <ul>
            {state.items.map((item) => (
              <li key={item.id}>{item.name}</li>
            ))}
          </ul>
          <span data-testid="status">{state.status}</span>
        </div>
      );
    }

    const pageOne: VaultFilter = { page: 1, pageSize: 12, sortBy: 'amount' };
    const pageTwo: VaultFilter = { page: 2, pageSize: 12, sortBy: 'amount' };

    const { rerender } = render(<Probe filter={pageOne} />);
    const firstSignal = loader.mock.calls[0][1] as AbortSignal;
    expect(firstSignal.aborted).toBe(false);

    rerender(<Probe filter={pageTwo} />);

    expect(firstSignal.aborted).toBe(true);
    expect(loader).toHaveBeenCalledTimes(2);
    expect((loader.mock.calls[1][0] as VaultFilter).page).toBe(2);

    first.resolve({ items: [vault('stale')], total: 1 });
    second.resolve({ items: [vault('fresh')], total: 24 });

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('data'));
    expect(screen.queryByText('Vault stale')).toBeNull();
    expect(screen.getByText('Vault fresh')).toBeInTheDocument();
  });

  test('a rejected load surfaces the error state and retry recovers', async () => {
    const loader = vi
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ items: [vault('ok')], total: 1 });
    const retryHolder: { current: (() => void) | null } = { current: null };

    function Probe() {
      const state = useVaultsPage(asLoader(loader), { page: 1 }, 12);
      retryHolder.current = state.retry;
      return <span data-testid="status">{state.status}</span>;
    }

    render(<Probe />);
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('error'));

    retryHolder.current?.();
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('data'));
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('useVaultsPage idle prefetch', () => {
  function stubIdle(): Array<() => void> {
    const callbacks: Array<() => void> = [];
    (window as unknown as { requestIdleCallback: unknown }).requestIdleCallback = (
      callback: () => void,
    ) => {
      callbacks.push(callback);
      return callbacks.length;
    };
    return callbacks;
  }

  function Probe({
    loader,
    filter,
  }: {
    loader: ReturnType<typeof vi.fn>;
    filter: VaultFilter;
  }) {
    useVaultsPage(asLoader(loader), filter, 12);
    return <div data-testid="probe" />;
  }

  test('prefetches the next page when the browser is idle', async () => {
    const idleCallbacks = stubIdle();
    const loader = vi.fn().mockResolvedValue({ items: [vault('a')], total: 30 });

    render(<Probe loader={loader} filter={{ page: 1, pageSize: 12, sortBy: 'createdAt' }} />);
    await waitFor(() => expect(loader).toHaveBeenCalledTimes(1));

    expect(idleCallbacks.length).toBe(1);
    idleCallbacks[0]();
    await waitFor(() => expect(loader).toHaveBeenCalledTimes(2));

    const prefetchFilter = loader.mock.calls[1][0] as VaultFilter;
    expect(prefetchFilter.page).toBe(2);
    expect(prefetchFilter.sortBy).toBe('createdAt');
  });

  test('does not prefetch past the last page', async () => {
    const idleCallbacks = stubIdle();
    const loader = vi.fn().mockResolvedValue({ items: [vault('a')], total: 3 });

    render(<Probe loader={loader} filter={{ page: 3, pageSize: 12, sortBy: 'createdAt' }} />);
    await waitFor(() => expect(loader).toHaveBeenCalledTimes(1));

    expect(idleCallbacks.length).toBe(0);
    expect(loader).toHaveBeenCalledTimes(1);
  });
});
