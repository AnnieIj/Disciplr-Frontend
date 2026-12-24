// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_NOTIFICATION_PAGE_SIZE,
  DEFAULT_VALIDATION_HISTORY_PAGE_SIZE,
  DEFAULT_TRANSACTIONS_PAGE_SIZE,
  DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE,
  NOTIFICATION_PAGE_SIZE_OPTIONS,
  NOTIFICATION_PAGE_SIZE_STORAGE_KEY,
  TRANSACTIONS_PAGE_SIZE_OPTIONS,
  TRANSACTIONS_PAGE_SIZE_STORAGE_KEY,
  VALIDATION_HISTORY_PAGE_SIZE_OPTIONS,
  VALIDATION_HISTORY_PAGE_SIZE_STORAGE_KEY,
  VAULT_TRANSACTIONS_PAGE_SIZE_OPTIONS,
  VAULT_TRANSACTIONS_PAGE_SIZE_STORAGE_KEY,
  isNotificationPageSize,
  isValidationHistoryPageSize,
  isVaultTransactionsPageSize,
  persistNotificationPageSize,
  persistTransactionsPageSize,
  persistValidationHistoryPageSize,
  persistVaultTransactionsPageSize,
  readNotificationPageSize,
  readTransactionsPageSize,
  readValidationHistoryPageSize,
  readVaultTransactionsPageSize,
} from '../pageSizePref';

describe('pageSizePref', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('accepts only supported validation history page sizes', () => {
    expect(VALIDATION_HISTORY_PAGE_SIZE_OPTIONS).toEqual([10, 25, 50]);
    expect(isValidationHistoryPageSize(10)).toBe(true);
    expect(isValidationHistoryPageSize(25)).toBe(true);
    expect(isValidationHistoryPageSize(50)).toBe(true);
    expect(isValidationHistoryPageSize(5)).toBe(false);
  });

  it('reads the default size when storage is empty', () => {
    expect(readValidationHistoryPageSize()).toBe(DEFAULT_VALIDATION_HISTORY_PAGE_SIZE);
  });

  it('reads a valid stored page size', () => {
    window.localStorage.setItem(VALIDATION_HISTORY_PAGE_SIZE_STORAGE_KEY, '25');

    expect(readValidationHistoryPageSize()).toBe(25);
  });

  it('falls back to the default for invalid stored values', () => {
    window.localStorage.setItem(VALIDATION_HISTORY_PAGE_SIZE_STORAGE_KEY, '999');

    expect(readValidationHistoryPageSize()).toBe(DEFAULT_VALIDATION_HISTORY_PAGE_SIZE);
  });

  it('persists valid page sizes', () => {
    expect(persistValidationHistoryPageSize(50)).toBe(50);
    expect(window.localStorage.getItem(VALIDATION_HISTORY_PAGE_SIZE_STORAGE_KEY)).toBe('50');
  });

  it('normalizes invalid persisted values to the default', () => {
    expect(persistValidationHistoryPageSize(7)).toBe(DEFAULT_VALIDATION_HISTORY_PAGE_SIZE);
    expect(window.localStorage.getItem(VALIDATION_HISTORY_PAGE_SIZE_STORAGE_KEY)).toBe('10');
  });

  it('handles storage read failures', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(readValidationHistoryPageSize()).toBe(DEFAULT_VALIDATION_HISTORY_PAGE_SIZE);
  });

  it('handles storage write failures', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(persistValidationHistoryPageSize(25)).toBe(25);
  });

  describe('notification page size', () => {
    it('accepts only supported notification page sizes (5, 10, 20)', () => {
      expect(NOTIFICATION_PAGE_SIZE_OPTIONS).toEqual([5, 10, 20]);
      expect(isNotificationPageSize(5)).toBe(true);
      expect(isNotificationPageSize(10)).toBe(true);
      expect(isNotificationPageSize(20)).toBe(true);
      expect(isNotificationPageSize(15)).toBe(false);
      expect(isNotificationPageSize(50)).toBe(false);
    });

    it('reads the default size 5 when storage is empty', () => {
      expect(readNotificationPageSize()).toBe(DEFAULT_NOTIFICATION_PAGE_SIZE);
      expect(DEFAULT_NOTIFICATION_PAGE_SIZE).toBe(5);
    });

    it('reads a valid stored notification page size', () => {
      window.localStorage.setItem(NOTIFICATION_PAGE_SIZE_STORAGE_KEY, '10');
      expect(readNotificationPageSize()).toBe(10);
    });

    it('falls back to default 5 for invalid stored values', () => {
      window.localStorage.setItem(NOTIFICATION_PAGE_SIZE_STORAGE_KEY, '999');
      expect(readNotificationPageSize()).toBe(DEFAULT_NOTIFICATION_PAGE_SIZE);
    });

    it('persists valid notification page sizes', () => {
      expect(persistNotificationPageSize(20)).toBe(20);
      expect(window.localStorage.getItem(NOTIFICATION_PAGE_SIZE_STORAGE_KEY)).toBe('20');
    });

    it('normalizes invalid persisted values to default 5', () => {
      expect(persistNotificationPageSize(17)).toBe(DEFAULT_NOTIFICATION_PAGE_SIZE);
      expect(window.localStorage.getItem(NOTIFICATION_PAGE_SIZE_STORAGE_KEY)).toBe('5');
    });

    it('handles storage read failures by falling back to 5', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked');
      });

      expect(readNotificationPageSize()).toBe(DEFAULT_NOTIFICATION_PAGE_SIZE);
    });

    it('handles storage write failures gracefully', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('blocked');
      });

      expect(persistNotificationPageSize(10)).toBe(10);
    });

    describe('transactions page size', () => {
      it('persists and restores a supported page size', () => {
        expect(TRANSACTIONS_PAGE_SIZE_OPTIONS).toEqual([10, 25, 50]);
        expect(readTransactionsPageSize()).toBe(DEFAULT_TRANSACTIONS_PAGE_SIZE);

        expect(persistTransactionsPageSize(25)).toBe(25);
        expect(window.localStorage.getItem(TRANSACTIONS_PAGE_SIZE_STORAGE_KEY)).toBe('25');
        expect(readTransactionsPageSize()).toBe(25);
      });

      it('falls back to the default for unsupported values', () => {
        window.localStorage.setItem(TRANSACTIONS_PAGE_SIZE_STORAGE_KEY, '15');
        expect(readTransactionsPageSize()).toBe(DEFAULT_TRANSACTIONS_PAGE_SIZE);
        expect(persistTransactionsPageSize(15)).toBe(DEFAULT_TRANSACTIONS_PAGE_SIZE);
      });
    });
  });

  describe('vault transactions page size', () => {
    it('accepts only supported vault transactions page sizes', () => {
      expect(VAULT_TRANSACTIONS_PAGE_SIZE_OPTIONS).toEqual([10, 25, 50]);
      expect(isVaultTransactionsPageSize(10)).toBe(true);
      expect(isVaultTransactionsPageSize(25)).toBe(true);
      expect(isVaultTransactionsPageSize(50)).toBe(true);
      expect(isVaultTransactionsPageSize(5)).toBe(false);
      expect(isVaultTransactionsPageSize(999)).toBe(false);
    });

    it('reads the default size when storage is empty', () => {
      expect(readVaultTransactionsPageSize()).toBe(DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE);
      expect(DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE).toBe(10);
    });

    it('reads a valid stored page size independently of validation history and transactions keys', () => {
      window.localStorage.setItem(VALIDATION_HISTORY_PAGE_SIZE_STORAGE_KEY, '50');
      window.localStorage.setItem(TRANSACTIONS_PAGE_SIZE_STORAGE_KEY, '50');
      expect(readVaultTransactionsPageSize()).toBe(DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE);

      window.localStorage.setItem(VAULT_TRANSACTIONS_PAGE_SIZE_STORAGE_KEY, '25');
      expect(readVaultTransactionsPageSize()).toBe(25);
    });

    it('falls back to the default for invalid stored values', () => {
      window.localStorage.setItem(VAULT_TRANSACTIONS_PAGE_SIZE_STORAGE_KEY, '999');
      expect(readVaultTransactionsPageSize()).toBe(DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE);

      window.localStorage.setItem(VAULT_TRANSACTIONS_PAGE_SIZE_STORAGE_KEY, 'invalid');
      expect(readVaultTransactionsPageSize()).toBe(DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE);
    });

    it('persists valid page sizes under vault-transactions-page-size only', () => {
      expect(persistVaultTransactionsPageSize(25)).toBe(25);
      expect(window.localStorage.getItem(VAULT_TRANSACTIONS_PAGE_SIZE_STORAGE_KEY)).toBe('25');
      expect(window.localStorage.getItem(VALIDATION_HISTORY_PAGE_SIZE_STORAGE_KEY)).toBeNull();
    });

    it('normalizes invalid persisted values to the default', () => {
      expect(persistVaultTransactionsPageSize(999)).toBe(DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE);
      expect(window.localStorage.getItem(VAULT_TRANSACTIONS_PAGE_SIZE_STORAGE_KEY)).toBe('10');
    });

    it('handles storage read failures', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked');
      });

      expect(readVaultTransactionsPageSize()).toBe(DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE);
    });

    it('handles storage write failures', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('blocked');
      });

      expect(persistVaultTransactionsPageSize(25)).toBe(25);
    });
  });
});
