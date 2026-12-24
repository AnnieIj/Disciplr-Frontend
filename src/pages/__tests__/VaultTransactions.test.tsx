import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import VaultTransactions from '../VaultTransactions';
import * as vaultService from '../../services/vaultService';
import * as csvUtils from '../../utils/csv';
import {
  DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE,
  VALIDATION_HISTORY_PAGE_SIZE_STORAGE_KEY,
  VAULT_TRANSACTIONS_PAGE_SIZE_STORAGE_KEY,
} from '../../utils/pageSizePref';
import type { Vault, VaultTransaction } from '../../types/vault';

vi.mock('../../utils/csv', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/csv')>();
  return {
    ...actual,
    downloadCsv: vi.fn(),
  };
});

vi.mock('../../context/WalletContext', () => ({
  useWallet: () => ({
    network: 'TESTNET',
    address: null,
    isConnecting: false,
    connectDemo: vi.fn(),
  }),
}));

const mockVault: Vault = {
  id: '1',
  name: 'Alpha Vault',
  status: 'active',
  amount: 12500,
  currency: 'USDC',
  createdAt: '2026-01-01T00:00:00.000Z',
  deadline: '2026-12-31T00:00:00.000Z',
  creatorAddress: 'GBVZ3KQKM4XNQPBEZMXPOLKQKM4XNQPBEZMXPOLKQK7L',
  verifierAddress: 'GVERIF3KQKM4XNQPBEZMXPOLKQKM4XNQPBEZMXPOLKQK',
  successAddress: 'GSUCC3KQKM4XNQPBEZMXPOLKQKM4XNQPBEZMXPOLKQK',
  failureAddress: 'GFAIL3KQKM4XNQPBEZMXPOLKQKM4XNQPBEZMXPOLKQK',
  contractAddress: 'GCONT3KQKM4XNQPBEZMXPOLKQKM4XNQPBEZMXPOLKQK',
  milestones: [],
  transactions: [],
};

const mockTransactions: VaultTransaction[] = [
  {
    id: 'tx-1',
    type: 'create',
    hash: '0x11111111111111111111111111111111',
    timestamp: '2026-01-01T10:00:00.000Z',
    amount: 12500,
  },
  {
    id: 'tx-2',
    type: 'validate',
    hash: '0x22222222222222222222222222222222',
    timestamp: '2026-02-01T10:00:00.000Z',
    amount: 5000,
  },
  {
    id: 'tx-3',
    type: 'release',
    hash: '0x33333333333333333333333333333333',
    timestamp: '2026-03-01T10:00:00.000Z',
    amount: 5000,
  },
];

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="location-search">{location.search}</div>;
}

function renderVaultTransactions(vaultId = '1', path?: string) {
  return render(
    <MemoryRouter initialEntries={[path ?? `/vaults/${vaultId}/transactions`]}>
      <Routes>
        <Route
          path="/vaults/:id/transactions"
          element={
            <>
              <VaultTransactions />
              <LocationDisplay />
            </>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

/** Build a deterministic list of transactions, newest (tx-N) to oldest (tx-1). */
function makeTransactions(count: number): VaultTransaction[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `tx-${index + 1}`,
    type: 'create' as const,
    hash: `0x${String(index + 1).padStart(32, '0')}`,
    timestamp: new Date(Date.UTC(2026, 0, index + 1, 10, 0, 0)).toISOString(),
    amount: 100 * (index + 1),
  }));
}

describe('VaultTransactions Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders invalid-id view without calling API when route id is hostile or invalid', async () => {
    const getVaultSpy = vi.spyOn(vaultService, 'getVault');
    const getTransactionsSpy = vi.spyOn(vaultService, 'getTransactions');

    renderVaultTransactions('__proto__');

    expect(screen.getByText(/Invalid vault identifier/i)).toBeInTheDocument();
    expect(screen.getByText(/The vault ID "__proto__" is not a valid identifier/i)).toBeInTheDocument();

    expect(getVaultSpy).not.toHaveBeenCalled();
    expect(getTransactionsSpy).not.toHaveBeenCalled();
  });

  it('renders not-found view when vault does not exist', async () => {
    vi.spyOn(vaultService, 'getVault').mockResolvedValue(undefined);
    vi.spyOn(vaultService, 'getTransactions').mockResolvedValue([]);

    renderVaultTransactions('99999');

    await waitFor(() => {
      expect(screen.getByText(/Vault not found/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/No vault with ID "99999" exists/i)).toBeInTheDocument();
  });

  it('renders empty transactions state when vault has no transactions', async () => {
    vi.spyOn(vaultService, 'getVault').mockResolvedValue(mockVault);
    vi.spyOn(vaultService, 'getTransactions').mockResolvedValue([]);

    renderVaultTransactions('1');

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Alpha Vault Transactions');
    });

    expect(screen.getByText(/No transactions found for this vault/i)).toBeInTheDocument();
    expect(screen.queryByLabelText('Transaction totals')).not.toBeInTheDocument();
    expect(document.title).toBe('Alpha Vault · Disciplr');

    // Back link is present
    const backLink = screen.getByRole('link', { name: /Back to Vault/i });
    expect(backLink).toBeInTheDocument();
    expect(backLink).toHaveAttribute('href', '/vaults/1');
  });

  it('renders formatted totals for one transaction', async () => {
    vi.spyOn(vaultService, 'getVault').mockResolvedValue(mockVault);
    vi.spyOn(vaultService, 'getTransactions').mockResolvedValue([
      {
        id: 'tx-single',
        type: 'create',
        hash: '0x11111111111111111111111111111111',
        timestamp: '2026-01-01T10:00:00.000Z',
        amount: 4.25,
        fee: 0.05,
      },
    ]);

    renderVaultTransactions('1');

    expect(await screen.findByText('1 transaction')).toBeInTheDocument();
    const summary = screen.getByLabelText('Transaction totals');
    expect(within(summary).getByText('4.25 USDC')).toBeInTheDocument();
    expect(within(summary).getByText('0.05 USDC')).toBeInTheDocument();
  });

  it('renders formatted totals for transactions and keeps them unchanged when sorting', async () => {
    const transactions: VaultTransaction[] = [
      {
        id: 'tx-amount-1',
        type: 'create',
        hash: '0x11111111111111111111111111111111',
        timestamp: '2026-01-01T10:00:00.000Z',
        amount: 10,
        fee: 0.1,
      },
      {
        id: 'tx-amount-2',
        type: 'release',
        hash: '0x22222222222222222222222222222222',
        timestamp: '2026-02-01T10:00:00.000Z',
        amount: 5.5,
        fee: 0.2,
      },
    ];
    vi.spyOn(vaultService, 'getVault').mockResolvedValue(mockVault);
    vi.spyOn(vaultService, 'getTransactions').mockResolvedValue(transactions);

    renderVaultTransactions('1');

    expect(await screen.findByText('2 transactions')).toBeInTheDocument();
    expect(screen.getByText('15.50 USDC')).toBeInTheDocument();
    expect(screen.getByText('0.30 USDC')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /When/i }));

    expect(screen.getByText('2 transactions')).toBeInTheDocument();
    expect(screen.getByText('15.50 USDC')).toBeInTheDocument();
    expect(screen.getByText('0.30 USDC')).toBeInTheDocument();
  });

  it('renders "Unknown Transaction" label for a transaction with type "unknown"', async () => {
    const unknownTx: VaultTransaction = {
      id: 'tx-unknown',
      type: 'unknown',
      hash: '0xdeadbeefdeadbeefdeadbeef',
      timestamp: '2026-04-01T10:00:00.000Z',
      amount: 0,
    };
    vi.spyOn(vaultService, 'getVault').mockResolvedValue(mockVault);
    vi.spyOn(vaultService, 'getTransactions').mockResolvedValue([unknownTx]);

    renderVaultTransactions('1');

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Alpha Vault Transactions');
    });

    expect(screen.getByText('Unknown Transaction')).toBeInTheDocument();
    expect(screen.queryByTestId('vault-tx-tx-unknown')).toBeInTheDocument();
  });

  it('renders transaction list sorted newest first by default and allows toggling sort order', async () => {
    vi.spyOn(vaultService, 'getVault').mockResolvedValue(mockVault);
    vi.spyOn(vaultService, 'getTransactions').mockResolvedValue(mockTransactions);

    renderVaultTransactions('1');

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Alpha Vault Transactions');
    });

    // Check document.title
    expect(document.title).toBe('Alpha Vault · Disciplr');

    // By default, newest first: tx-3 (March), tx-2 (February), tx-1 (January)
    const txElements = screen.getAllByTestId(/^vault-tx-/);
    expect(txElements).toHaveLength(3);
    expect(txElements[0]).toHaveAttribute('data-testid', 'vault-tx-tx-3');
    expect(txElements[1]).toHaveAttribute('data-testid', 'vault-tx-tx-2');
    expect(txElements[2]).toHaveAttribute('data-testid', 'vault-tx-tx-1');

    // Toggle sort order via sortable When header
    const whenHeader = screen.getByRole('columnheader', { name: /When/i });
    const amountHeader = screen.getByRole('columnheader', { name: /Amount/i });
    expect(whenHeader).toHaveAttribute('aria-sort', 'descending');
    expect(amountHeader).toHaveAttribute('aria-sort', 'none');

    const whenButton = screen.getByRole('button', { name: /When/i });
    fireEvent.click(whenButton);

    // Now oldest first: tx-1, tx-2, tx-3
    expect(whenHeader).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getByTestId('location-search')).toHaveTextContent('?sort=timestamp&dir=asc');
    const sortedTxElements = screen.getAllByTestId(/^vault-tx-/);
    expect(sortedTxElements[0]).toHaveAttribute('data-testid', 'vault-tx-tx-1');
    expect(sortedTxElements[1]).toHaveAttribute('data-testid', 'vault-tx-tx-2');
    expect(sortedTxElements[2]).toHaveAttribute('data-testid', 'vault-tx-tx-3');

    // Click Amount header: ascending first, then descending
    const amountButton = screen.getByRole('button', { name: /Amount/i });
    fireEvent.click(amountButton);
    expect(amountHeader).toHaveAttribute('aria-sort', 'ascending');
    expect(whenHeader).toHaveAttribute('aria-sort', 'none');
    expect(screen.getByTestId('location-search')).toHaveTextContent('?sort=amount&dir=asc');

    fireEvent.click(amountButton);
    expect(amountHeader).toHaveAttribute('aria-sort', 'descending');
    expect(screen.getByTestId('location-search')).toHaveTextContent('?sort=amount&dir=desc');
    expect(screen.getByText('Sorted by amount, descending')).toBeInTheDocument();
  });
});

describe('VaultTransactions pagination', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Force the default page size so page maths are deterministic.
    window.localStorage.clear();
  });

  async function renderWithTransactions(count: number, path?: string) {
    vi.spyOn(vaultService, 'getVault').mockResolvedValue(mockVault);
    vi.spyOn(vaultService, 'getTransactions').mockResolvedValue(makeTransactions(count));

    renderVaultTransactions('1', path);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
        'Alpha Vault Transactions'
      );
    });
  }

  it('renders only the first page of rows and announces the page indicator', async () => {
    await renderWithTransactions(25);

    const rows = screen.getAllByTestId(/^vault-tx-/);
    expect(rows).toHaveLength(DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE);
    // Newest-first: tx-25 down to tx-16 on page 1.
    expect(rows[0]).toHaveAttribute('data-testid', 'vault-tx-tx-25');
    expect(rows[rows.length - 1]).toHaveAttribute('data-testid', 'vault-tx-tx-16');

    const indicator = screen.getByText('Page 1 of 3');
    expect(indicator).toBeInTheDocument();
    expect(indicator).toHaveAttribute('aria-live', 'polite');

    expect(screen.getByLabelText('Vault transaction pagination')).toBeInTheDocument();
  });

  it('shows the remaining rows on the last page', async () => {
    await renderWithTransactions(25);

    fireEvent.click(screen.getByRole('button', { name: 'Go to page 3' }));

    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument();
    const rows = screen.getAllByTestId(/^vault-tx-/);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveAttribute('data-testid', 'vault-tx-tx-5');
    expect(rows[4]).toHaveAttribute('data-testid', 'vault-tx-tx-1');
  });

  it('clamps an out-of-range page param to the last page', async () => {
    await renderWithTransactions(25, '/vaults/1/transactions?page=9');

    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^vault-tx-/)).toHaveLength(5);
  });

  it('hides pagination when the list fits on a single page', async () => {
    vi.spyOn(vaultService, 'getVault').mockResolvedValue(mockVault);
    vi.spyOn(vaultService, 'getTransactions').mockResolvedValue(mockTransactions);

    renderVaultTransactions('1');

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
        'Alpha Vault Transactions'
      );
    });

    expect(screen.getAllByTestId(/^vault-tx-/)).toHaveLength(3);
    expect(screen.queryByLabelText('Vault transaction pagination')).not.toBeInTheDocument();
  });

  it('returns to the first page when the sort order is toggled', async () => {
    await renderWithTransactions(25, '/vaults/1/transactions?page=3');

    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /When/i }));

    expect(screen.getByRole('columnheader', { name: /When/i })).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    const rows = screen.getAllByTestId(/^vault-tx-/);
    expect(rows).toHaveLength(DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE);
    // Oldest-first after the toggle: tx-1 is now the first row.
    expect(rows[0]).toHaveAttribute('data-testid', 'vault-tx-tx-1');
  });

  it('renders a visible Page size label tied via htmlFor to the select', async () => {
    await renderWithTransactions(25);

    const select = screen.getByLabelText('Page size') as HTMLSelectElement;
    const label = screen.getByText('Page size');

    expect(label.tagName).toBe('LABEL');
    expect(label).toBeVisible();
    expect(label).toHaveAttribute('for', select.id);
    expect(select.value).toBe(String(DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE));
  });

  it('persists a selected page size under vault-transactions-page-size and not validation-history-page-size', async () => {
    await renderWithTransactions(25);

    const select = screen.getByLabelText('Page size') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: '25' } });

    expect(select.value).toBe('25');
    expect(window.localStorage.getItem(VAULT_TRANSACTIONS_PAGE_SIZE_STORAGE_KEY)).toBe('25');
    expect(window.localStorage.getItem(VALIDATION_HISTORY_PAGE_SIZE_STORAGE_KEY)).toBeNull();
    expect(screen.getAllByTestId(/^vault-tx-/)).toHaveLength(25);
  });

  it('ignores validation-history-page-size and falls back to default when stored vault-transactions-page-size is invalid', async () => {
    window.localStorage.setItem(VALIDATION_HISTORY_PAGE_SIZE_STORAGE_KEY, '50');
    window.localStorage.setItem(VAULT_TRANSACTIONS_PAGE_SIZE_STORAGE_KEY, '999');

    await renderWithTransactions(25);

    const select = screen.getByLabelText('Page size') as HTMLSelectElement;
    expect(select.value).toBe(String(DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE));
    expect(screen.getAllByTestId(/^vault-tx-/)).toHaveLength(DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE);
  });

  it('recomputes a valid page and keeps the first visible row on screen when changing size from page 3', async () => {
    await renderWithTransactions(25, '/vaults/1/transactions?page=3');

    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument();
    // On page 3 (size 10, newest-first), first visible row is index 20 -> tx-5.
    const firstRowBefore = screen.getAllByTestId(/^vault-tx-/)[0];
    expect(firstRowBefore).toHaveAttribute('data-testid', 'vault-tx-tx-5');

    fireEvent.change(screen.getByLabelText('Page size'), { target: { value: '25' } });

    expect(screen.getByTestId('location-search')).toHaveTextContent('');
    expect(screen.getAllByTestId(/^vault-tx-/)).toHaveLength(25);
    expect(screen.getByTestId('vault-tx-tx-5')).toBeInTheDocument();
  });

  it('recomputes the page to keep the first visible row on screen across multi-page resizes', async () => {
    await renderWithTransactions(60, '/vaults/1/transactions?page=4');

    // Page 4 at size 10 shows indices 30..39 -> newest-first: tx-30..tx-21.
    expect(screen.getByText('Page 4 of 6')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^vault-tx-/)[0]).toHaveAttribute('data-testid', 'vault-tx-tx-30');

    // Switching to size 25: floor(30 / 25) + 1 = page 2 (indices 25..49 -> tx-35..tx-11).
    fireEvent.change(screen.getByLabelText('Page size'), { target: { value: '25' } });

    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
    expect(screen.getByTestId('location-search')).toHaveTextContent('?page=2');
    expect(screen.getByTestId('vault-tx-tx-30')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^vault-tx-/)[0]).toHaveAttribute('data-testid', 'vault-tx-tx-35');

    // Switching back to size 10 from page 2 (first visible index 25 -> tx-35):
    // floor(25 / 10) + 1 = page 3 (indices 20..29 -> tx-40..tx-31).
    fireEvent.change(screen.getByLabelText('Page size'), { target: { value: '10' } });

    expect(screen.getByText('Page 3 of 6')).toBeInTheDocument();
    expect(screen.getByTestId('location-search')).toHaveTextContent('?page=3');
    expect(screen.getByTestId('vault-tx-tx-35')).toBeInTheDocument();
  });
});

describe('VaultTransactions CSV export', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  async function renderWithTransactions(
    transactions: VaultTransaction[],
    vault: Vault = mockVault,
    path?: string
  ) {
    vi.spyOn(vaultService, 'getVault').mockResolvedValue(vault);
    vi.spyOn(vaultService, 'getTransactions').mockResolvedValue(transactions);

    renderVaultTransactions(vault.id, path);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
        `${vault.name} Transactions`
      );
    });
  }

  it('exports every row across all pages with a single downloadCsv call', async () => {
    const transactions = makeTransactions(25);
    await renderWithTransactions(transactions);

    // Only the first page is rendered.
    expect(screen.getAllByTestId(/^vault-tx-/)).toHaveLength(
      DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE
    );

    const getVaultSpy = vi.spyOn(vaultService, 'getVault');
    const getTransactionsSpy = vi.spyOn(vaultService, 'getTransactions');
    const fetchSpy = vi.fn();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    try {
      fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));

      const downloadCsvMock = vi.mocked(csvUtils.downloadCsv);
      expect(downloadCsvMock).toHaveBeenCalledTimes(1);

      const [csv, filename] = downloadCsvMock.mock.calls[0];
      expect(filename).toMatch(/^vault-1-transactions-\d{8}\.csv$/);

      const lines = csv.trim().split('\n');
      // Header + every transaction across all pages.
      expect(lines).toHaveLength(transactions.length + 1);
      for (const tx of transactions) {
        expect(csv).toContain(tx.hash);
      }

      // Export must not trigger any network activity.
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(getVaultSpy).toHaveBeenCalledTimes(1);
      expect(getTransactionsSpy).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('sanitises the vault ID in the export filename', async () => {
    const hostileVault: Vault = { ...mockVault, id: '../x', name: 'Hostile Vault' };
    await renderWithTransactions(mockTransactions, hostileVault, '/vaults/../x/transactions');

    fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));

    const downloadCsvMock = vi.mocked(csvUtils.downloadCsv);
    expect(downloadCsvMock).toHaveBeenCalledTimes(1);

    const [, filename] = downloadCsvMock.mock.calls[0];
    expect(filename).toMatch(/^vault-x-transactions-\d{8}\.csv$/);
    expect(filename).not.toContain('/');
    expect(filename).not.toContain('..');
  });

  it('disables the export button with an explanation when there are no transactions', async () => {
    await renderWithTransactions([]);

    const exportButton = screen.getByRole('button', { name: /Export CSV/i });
    expect(exportButton).toBeDisabled();

    const explanation = screen.getByText(/no transactions to export/i);
    expect(explanation).toBeInTheDocument();
    expect(exportButton).toHaveAttribute('aria-describedby', explanation.id);

    fireEvent.click(exportButton);
    expect(vi.mocked(csvUtils.downloadCsv)).not.toHaveBeenCalled();
  });

  it('escapes a memo starting with "=" in the exported CSV', async () => {
    const formulaTx: VaultTransaction = {
      id: 'tx-formula',
      type: 'create',
      hash: '0x44444444444444444444444444444444',
      timestamp: '2026-05-01T10:00:00.000Z',
      amount: 1.5,
      memo: '=SUM(A1:A2)',
    };
    await renderWithTransactions([formulaTx]);

    fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));

    const downloadCsvMock = vi.mocked(csvUtils.downloadCsv);
    expect(downloadCsvMock).toHaveBeenCalledTimes(1);

    const [csv] = downloadCsvMock.mock.calls[0];
    expect(csv).toContain("'=SUM(A1:A2)");
    expect(csv).not.toMatch(/(^|,)=SUM\(/);
  });

  it('announces the exported row count in a polite live region', async () => {
    await renderWithTransactions(mockTransactions);

    fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));

    const status = await screen.findByText('Exported 3 transactions');
    expect(status).toBeInTheDocument();
    expect(status).toHaveAttribute('aria-live', 'polite');
  });
});

describe('VaultTransactions type and status filters', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  const mixedTransactions: VaultTransaction[] = [
    {
      id: 'tx-1',
      type: 'create',
      status: 'confirmed',
      hash: '0x11111111111111111111111111111111',
      timestamp: '2026-01-01T10:00:00.000Z',
      amount: 100,
      fee: 0.1,
    },
    {
      id: 'tx-2',
      type: 'validate',
      status: 'pending',
      hash: '0x22222222222222222222222222222222',
      timestamp: '2026-02-01T10:00:00.000Z',
      amount: 200,
      fee: 0.2,
    },
    {
      id: 'tx-3',
      type: 'release',
      status: 'failed',
      hash: '0x33333333333333333333333333333333',
      timestamp: '2026-03-01T10:00:00.000Z',
      amount: 300,
      fee: 0.3,
    },
  ];

  it('filters rows by ?type=release from the URL and updates totals and live count', async () => {
    vi.spyOn(vaultService, 'getVault').mockResolvedValue(mockVault);
    vi.spyOn(vaultService, 'getTransactions').mockResolvedValue(mixedTransactions);

    renderVaultTransactions('1', '/vaults/1/transactions?type=release');

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Alpha Vault Transactions');
    });

    const rows = screen.getAllByTestId(/^vault-tx-/);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveAttribute('data-testid', 'vault-tx-tx-3');

    const typeSelect = screen.getByLabelText('Type') as HTMLSelectElement;
    expect(typeSelect.value).toBe('release');

    const summary = screen.getByLabelText('Transaction totals');
    expect(within(summary).getByText('Filtered transactions')).toBeInTheDocument();
    expect(within(summary).getByText('300.00 USDC')).toBeInTheDocument();

    expect(screen.getByText('Showing 1 of 3 transactions')).toHaveAttribute('aria-live', 'polite');
  });

  it('ignores invalid ?type=bogus and shows all rows', async () => {
    vi.spyOn(vaultService, 'getVault').mockResolvedValue(mockVault);
    vi.spyOn(vaultService, 'getTransactions').mockResolvedValue(mixedTransactions);

    renderVaultTransactions('1', '/vaults/1/transactions?type=bogus&status=nope');

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Alpha Vault Transactions');
    });

    expect(screen.getAllByTestId(/^vault-tx-/)).toHaveLength(3);
    expect((screen.getByLabelText('Type') as HTMLSelectElement).value).toBe('all');
    expect((screen.getByLabelText('Status') as HTMLSelectElement).value).toBe('all');
  });

  it('resets page to 1 when changing status filter from page 3', async () => {
    const manyTransactions: VaultTransaction[] = Array.from({ length: 25 }, (_, i) => ({
      id: `tx-${i + 1}`,
      type: 'create' as const,
      status: i < 15 ? ('confirmed' as const) : ('failed' as const),
      hash: `0x${String(i + 1).padStart(32, '0')}`,
      timestamp: new Date(Date.UTC(2026, 0, i + 1, 10, 0, 0)).toISOString(),
      amount: 100,
    }));

    vi.spyOn(vaultService, 'getVault').mockResolvedValue(mockVault);
    vi.spyOn(vaultService, 'getTransactions').mockResolvedValue(manyTransactions);

    renderVaultTransactions('1', '/vaults/1/transactions?page=3');

    await waitFor(() => {
      expect(screen.getByText('Page 3 of 3')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'confirmed' } });

    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^vault-tx-/)).toHaveLength(DEFAULT_VAULT_TRANSACTIONS_PAGE_SIZE);
  });

  it('shows filtered empty state when nothing matches and clears filters on button click', async () => {
    vi.spyOn(vaultService, 'getVault').mockResolvedValue(mockVault);
    vi.spyOn(vaultService, 'getTransactions').mockResolvedValue(mixedTransactions);

    renderVaultTransactions('1', '/vaults/1/transactions?type=redirect');

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Alpha Vault Transactions');
    });

    expect(screen.getByText('No transactions match these filters.')).toBeInTheDocument();
    expect(screen.queryByText('No transactions found for this vault.')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(screen.getAllByTestId(/^vault-tx-/)).toHaveLength(3);
    expect((screen.getByLabelText('Type') as HTMLSelectElement).value).toBe('all');
  });
});
