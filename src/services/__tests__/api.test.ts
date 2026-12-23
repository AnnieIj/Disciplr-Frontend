import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  buildVaultQuery,
  cacheKey,
  cached,
  clearApiCache,
  isApiMode,
  requestJson,
  vaultsUrl,
} from '../api';

function jsonResponse(payload: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    json: async () => payload,
  } as unknown as Response;
}

describe('buildVaultQuery', () => {
  test('includes every paging, sorting and filter param', () => {
    const params = buildVaultQuery({
      page: 3,
      pageSize: 12,
      sortBy: 'endTimestamp',
      sortOrder: 'asc',
      status: 'active',
      creator: 'GABC',
      search: 'alpha',
    });

    expect(params.get('page')).toBe('3');
    expect(params.get('pageSize')).toBe('12');
    expect(params.get('sortBy')).toBe('endTimestamp');
    expect(params.get('sortOrder')).toBe('asc');
    expect(params.get('status')).toBe('active');
    expect(params.get('creator')).toBe('GABC');
    expect(params.get('search')).toBe('alpha');
  });

  test('omits absent params and the "all" status pseudo-filter', () => {
    const params = buildVaultQuery({ status: 'all', search: '' });
    expect(params.toString()).toBe('');
    expect(params.has('page')).toBe(false);
    expect(params.has('status')).toBe(false);
  });

  test('keeps explicit status filters that are real vault statuses', () => {
    const params = buildVaultQuery({ status: 'completed' });
    expect(params.get('status')).toBe('completed');
  });
});

describe('cacheKey', () => {
  test('includes every query param in the key', () => {
    const base = cacheKey('/api/vaults', buildVaultQuery({ page: 1, pageSize: 12 }));

    expect(cacheKey('/api/vaults', buildVaultQuery({ page: 2, pageSize: 12 }))).not.toBe(base);
    expect(cacheKey('/api/vaults', buildVaultQuery({ page: 1, pageSize: 25 }))).not.toBe(base);
    expect(
      cacheKey('/api/vaults', buildVaultQuery({ page: 1, pageSize: 12, sortBy: 'amount' })),
    ).not.toBe(base);
    expect(
      cacheKey('/api/vaults', buildVaultQuery({ page: 1, pageSize: 12, sortOrder: 'asc' })),
    ).not.toBe(base);
    expect(
      cacheKey('/api/vaults', buildVaultQuery({ page: 1, pageSize: 12, status: 'active' })),
    ).not.toBe(base);
    expect(
      cacheKey('/api/vaults', buildVaultQuery({ page: 1, pageSize: 12, creator: 'GABC' })),
    ).not.toBe(base);
    expect(
      cacheKey('/api/vaults', buildVaultQuery({ page: 1, pageSize: 12, search: 'alpha' })),
    ).not.toBe(base);
    expect(cacheKey('/api/vaults', buildVaultQuery({ page: 1, pageSize: 12 }))).toBe(base);
  });
});

describe('requestJson', () => {
  test('requests path plus query and forwards the abort signal', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse({ items: [], total: 0 }));
    const controller = new AbortController();
    const params = buildVaultQuery({ page: 2, sortBy: 'amount', sortOrder: 'asc' });

    await requestJson('/api/vaults', params, { fetcher, signal: controller.signal });

    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/vaults?page=2&sortBy=amount&sortOrder=asc');
    expect(init.signal).toBe(controller.signal);
  });

  test('throws when the response is not ok', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse({}, false, 500));
    await expect(
      requestJson('/api/vaults', new URLSearchParams(), { fetcher }),
    ).rejects.toThrow('status 500');
  });
});

describe('cached', () => {
  beforeEach(() => {
    clearApiCache();
  });

  test('reuses one entry for identical params and refetches when any param changes', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse({ items: [], total: 4 }));
    const pageOne = buildVaultQuery({ page: 1, pageSize: 12, sortBy: 'createdAt' });
    const pageTwo = buildVaultQuery({ page: 2, pageSize: 12, sortBy: 'createdAt' });

    await cached('/api/vaults', pageOne, { fetcher });
    await cached('/api/vaults', pageOne, { fetcher });
    expect(fetcher).toHaveBeenCalledTimes(1);

    await cached('/api/vaults', pageTwo, { fetcher });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  test('does not cache failed requests', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, false, 503))
      .mockResolvedValueOnce(jsonResponse({ items: [], total: 0 }));
    const params = buildVaultQuery({ page: 1 });

    await expect(cached('/api/vaults', params, { fetcher })).rejects.toThrow();
    await cached('/api/vaults', params, { fetcher });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  test('expires entries after the TTL', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse({ items: [], total: 0 }));
    const params = buildVaultQuery({ page: 1 });

    await cached('/api/vaults', params, { fetcher, ttlMs: -1 });
    await cached('/api/vaults', params, { fetcher });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe('mode detection and URL building', () => {
  test('fixture mode is the default without an explicit opt-in', () => {
    expect(isApiMode()).toBe(false);
  });

  test('vaultsUrl appends the full query string', () => {
    expect(vaultsUrl('/api/vaults', { page: 4, status: 'failed' })).toBe(
      '/api/vaults?page=4&status=failed',
    );
    expect(vaultsUrl('/api/vaults')).toBe('/api/vaults');
  });
});
