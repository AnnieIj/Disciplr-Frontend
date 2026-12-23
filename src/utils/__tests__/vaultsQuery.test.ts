import { describe, expect, test } from 'vitest';
import {
  applyVaultsQuery,
  DEFAULT_VAULTS_URL_STATE,
  filterVaults,
  paginateVaults,
  parseVaultsQuery,
  sortVaults,
  toBackendSortField,
  VAULTS_PAGE_SIZE,
  VAULT_SORT_FIELD_BY_KEY,
} from '../vaultsQuery';
import type { Vault } from '../../types/vault';

function vault(overrides: Partial<Vault> = {}): Vault {
  return {
    id: '1',
    name: 'Vault',
    amount: 100,
    currency: 'USDC',
    status: 'active',
    deadline: '2025-01-01T00:00:00Z',
    ...overrides,
  };
}

const SAMPLE: Vault[] = [
  vault({ id: 'a', name: 'Alpha', amount: 500, status: 'active', createdAt: '2025-01-03T00:00:00Z', deadline: '2025-03-03T00:00:00Z' }),
  vault({ id: 'b', name: 'Beta', amount: 1500, status: 'failed', createdAt: '2025-01-02T00:00:00Z', deadline: '2025-02-02T00:00:00Z' }),
  vault({ id: 'c', name: 'Gamma', amount: 50, status: 'completed', createdAt: '2025-01-01T00:00:00Z', deadline: '2025-01-01T00:00:00Z' }),
];

describe('VAULTS_PAGE_SIZE', () => {
  test('matches the backend default page size', () => {
    expect(VAULTS_PAGE_SIZE).toBe(12);
  });
});

describe('toBackendSortField', () => {
  test('maps every URL sort key onto a backend sort field', () => {
    expect(toBackendSortField('recent')).toBe('createdAt');
    expect(toBackendSortField('amount')).toBe('amount');
    expect(toBackendSortField('deadline')).toBe('endTimestamp');
    expect(toBackendSortField('status')).toBe('status');
    expect(Object.keys(VAULT_SORT_FIELD_BY_KEY)).toEqual([
      'recent',
      'amount',
      'deadline',
      'status',
    ]);
  });
});

describe('parseVaultsQuery', () => {
  test('fills defaults when the URL carries no state', () => {
    expect(parseVaultsQuery(new URLSearchParams())).toEqual(DEFAULT_VAULTS_URL_STATE);
  });

  test('reads page, page size, sort, order, status and search from the URL', () => {
    const state = parseVaultsQuery(
      new URLSearchParams('page=4&pageSize=25&sortBy=amount&sortOrder=asc&status=failed&q=reserve'),
    );
    expect(state).toEqual({
      page: 4,
      pageSize: 25,
      sortBy: 'amount',
      sortOrder: 'asc',
      status: 'failed',
      search: 'reserve',
    });
  });

  test('ignores unknown or malformed values', () => {
    const state = parseVaultsQuery(
      new URLSearchParams('page=0&sortBy=bogus&sortOrder=sideways&status=nope'),
    );
    expect(state.page).toBe(1);
    expect(state.sortBy).toBe('recent');
    expect(state.sortOrder).toBe('desc');
    expect(state.status).toBe('all');
  });
});

describe('applyVaultsQuery', () => {
  test('changing a filter resets the page to 1', () => {
    const start = new URLSearchParams('page=5&sortBy=amount');
    for (const partial of [
      { status: 'failed' },
      { sortBy: 'deadline' },
      { sortOrder: 'asc' },
      { pageSize: 25 },
      { search: 'reserve' },
    ]) {
      const next = applyVaultsQuery(start, partial);
      expect(next.get('page')).toBeNull();
    }
  });

  test('a pure page change keeps the page index', () => {
    const next = applyVaultsQuery(new URLSearchParams('status=failed'), { page: 3 });
    expect(next.get('page')).toBe('3');
    expect(next.get('status')).toBe('failed');
  });

  test('writes an explicit page 1 and drops default-valued params', () => {
    const next = applyVaultsQuery(new URLSearchParams('page=9'), {
      page: 1,
      sortBy: 'recent',
      sortOrder: 'desc',
      status: 'all',
      search: '',
    });
    expect(next.toString()).toBe('');
  });

  test('keeps non-default filter values in the URL', () => {
    const next = applyVaultsQuery(new URLSearchParams('page=9'), {
      status: 'completed',
      sortBy: 'deadline',
      sortOrder: 'asc',
      pageSize: 25,
      search: 'fund',
    });
    expect(next.toString()).toBe(
      'pageSize=25&sortBy=deadline&sortOrder=asc&status=completed&q=fund',
    );
  });
});

describe('sortVaults', () => {
  test('sorts by newest first by default', () => {
    expect(sortVaults(SAMPLE, 'recent').map((v) => v.id)).toEqual(['a', 'b', 'c']);
    expect(sortVaults(SAMPLE, 'recent', 'asc').map((v) => v.id)).toEqual(['c', 'b', 'a']);
  });

  test('sorts by amount and deadline in both directions', () => {
    expect(sortVaults(SAMPLE, 'amount', 'asc').map((v) => v.id)).toEqual(['c', 'a', 'b']);
    expect(sortVaults(SAMPLE, 'amount', 'desc').map((v) => v.id)).toEqual(['b', 'a', 'c']);
    expect(sortVaults(SAMPLE, 'deadline', 'desc').map((v) => v.id)).toEqual(['a', 'b', 'c']);
  });

  test('sorts by status rank', () => {
    expect(sortVaults(SAMPLE, 'status', 'asc').map((v) => v.status)).toEqual([
      'active',
      'completed',
      'failed',
    ]);
  });
});

describe('filterVaults', () => {
  test('filters by status and case-insensitive name search', () => {
    expect(filterVaults(SAMPLE, 'all', '').map((v) => v.id)).toEqual(['a', 'b', 'c']);
    expect(filterVaults(SAMPLE, 'failed', '').map((v) => v.id)).toEqual(['b']);
    expect(filterVaults(SAMPLE, 'all', '  GAMMA ').map((v) => v.id)).toEqual(['c']);
    expect(filterVaults(SAMPLE, 'active', 'gamma')).toEqual([]);
  });
});

describe('paginateVaults', () => {
  test('slices the fixture list and reports totals', () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      vault({ id: `v${index}`, name: `Vault ${index}` }),
    );
    const page = paginateVaults(many, 2, 12);
    expect(page.items).toHaveLength(12);
    expect(page.currentPage).toBe(2);
    expect(page.pageCount).toBe(3);
    expect(page.totalItems).toBe(30);
  });

  test('clamps an out-of-range page back into range', () => {
    const page = paginateVaults(SAMPLE, 9, 12);
    expect(page.currentPage).toBe(1);
    expect(page.items).toHaveLength(3);
  });
});
