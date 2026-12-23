import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  listVaults,
  listVaultsPage,
  normalizeVault,
  parseVaultsPage,
  vaultsPageUrl,
} from '../vaultService';
import { clearApiCache } from '../api';
import { mergeDemoVaults, DEMO_VAULTS } from '../demoVaults';
import type { Vault } from '../../types/vault';

function jsonResponse(payload: unknown) {
  return {
    ok: true,
    status: 200,
    json: async () => payload,
  } as unknown as Response;
}

function fixtureVault(overrides: Partial<Vault> = {}): Vault {
  return {
    id: '10',
    name: 'Fixture Vault',
    amount: 1000,
    currency: 'USDC',
    status: 'active',
    deadline: '2025-02-02T00:00:00Z',
    ...overrides,
  };
}

describe('normalizeVault', () => {
  test('maps backend field names onto the UI vault shape', () => {
    const vault = normalizeVault({
      _id: 'backend-1',
      title: 'On-chain vault',
      targetAmount: '4500',
      status: 'pending_validation',
      endTimestamp: '2025-06-01T00:00:00Z',
      createdAt: '2025-01-01T00:00:00Z',
    });

    expect(vault).toEqual({
      id: 'backend-1',
      name: 'On-chain vault',
      amount: 4500,
      currency: 'USDC',
      status: 'pending_validation',
      deadline: '2025-06-01T00:00:00Z',
      createdAt: '2025-01-01T00:00:00Z',
    });
  });

  test('falls back to safe defaults for sparse rows', () => {
    const vault = normalizeVault({});
    expect(vault.id).toBe('');
    expect(vault.name).toBe('Untitled vault');
    expect(vault.amount).toBe(0);
    expect(vault.currency).toBe('USDC');
    expect(vault.status).toBe('active');
  });
});

describe('parseVaultsPage', () => {
  test('reads items and total from the enveloped response', () => {
    const page = parseVaultsPage({
      items: [{ id: '1', name: 'A', amount: 5, status: 'active', endTimestamp: '2025-01-01' }],
      total: 57,
    });
    expect(page.items).toHaveLength(1);
    expect(page.items[0].deadline).toBe('2025-01-01');
    expect(page.total).toBe(57);
  });

  test('accepts vaults/totalCount envelope variants', () => {
    const page = parseVaultsPage({
      vaults: [{ vaultId: '7', name: 'B', status: 'completed' }],
      totalCount: '31',
    });
    expect(page.items[0].id).toBe('7');
    expect(page.total).toBe(31);
  });

  test('falls back to the returned row count for a bare array', () => {
    const page = parseVaultsPage([
      { id: '1', name: 'A', status: 'active' },
      { id: '2', name: 'B', status: 'failed' },
    ]);
    expect(page.items.map((vault) => vault.name)).toEqual(['A', 'B']);
    expect(page.total).toBe(2);
  });
});

describe('listVaultsPage', () => {
  beforeEach(() => {
    clearApiCache();
  });

  test('requests one page with every query param and returns items plus total', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      jsonResponse({ items: [{ id: '1', name: 'A', status: 'active' }], total: 30 }),
    );
    const controller = new AbortController();

    const page = await listVaultsPage(
      { page: 2, pageSize: 12, sortBy: 'amount', sortOrder: 'desc', status: 'failed' },
      { fetcher, signal: controller.signal },
    );

    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      '/api/vaults?page=2&pageSize=12&sortBy=amount&sortOrder=desc&status=failed',
    );
    expect(init.signal).toBe(controller.signal);
    expect(page.total).toBe(30);
    expect(page.items[0].name).toBe('A');
  });

  test('serves a repeated identical page from the cache', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse({ items: [], total: 0 }));

    await listVaultsPage({ page: 1, sortBy: 'createdAt' }, { fetcher });
    await listVaultsPage({ page: 1, sortBy: 'createdAt' }, { fetcher });

    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  test('listVaults keeps the whole-collection signature on top of the page fetch', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      jsonResponse({ items: [{ id: '9', name: 'Legacy', status: 'active' }], total: 1 }),
    );

    const vaults = await listVaults({}, { fetcher });

    expect(vaults.map((vault) => vault.name)).toEqual(['Legacy']);
  });

  test('vaultsPageUrl carries every query param', () => {
    expect(vaultsPageUrl({ page: 3, pageSize: 12, sortBy: 'status' })).toBe(
      '/api/vaults?page=3&pageSize=12&sortBy=status',
    );
  });
});

describe('mergeDemoVaults', () => {
  test('overlays demo rows by id and appends the rest', () => {
    const fetched = [
      fixtureVault({ id: '1', name: 'Replaced row' }),
      fixtureVault({ id: '20', name: 'Kept row' }),
    ];
    const demo = [
      fixtureVault({ id: '1', name: 'Demo replacement' }),
      fixtureVault({ id: 'demo-1', name: 'Extra demo vault' }),
    ];

    const merged = mergeDemoVaults(fetched, demo);

    expect(merged.map((vault) => vault.name)).toEqual([
      'Demo replacement',
      'Kept row',
      'Extra demo vault',
    ]);
  });

  test('the built-in demo vaults remain part of the overlay set', () => {
    const merged = mergeDemoVaults([fixtureVault({ id: '99' })]);
    const ids = merged.map((vault) => vault.id);
    for (const demo of DEMO_VAULTS) {
      expect(ids).toContain(demo.id);
    }
    expect(ids).toContain('99');
  });
});
