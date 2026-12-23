import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import Vaults, { VaultsInner } from '../../pages/Vaults';
import type { VaultFilter } from '../../services/api';
import type { VaultsPage } from '../../services/vaultService';
import type { Vault } from '../../types/vault';

// Helper to mock fetch function
const mockSuccess = <T,>(data: T) => vi.fn().mockResolvedValue(data);
const mockFailure = (message = 'Network error') => vi.fn().mockRejectedValue(new Error(message));

function fixtureVault(overrides: Partial<Vault> = {}): Vault {
  return {
    id: '100',
    name: 'Fixture Vault',
    amount: 900,
    currency: 'USDC',
    status: 'active',
    deadline: '2025-05-05T00:00:00Z',
    ...overrides,
  };
}

function manyFixtureVaults(count: number): Vault[] {
  return Array.from({ length: count }, (_, index) =>
    fixtureVault({ id: `f${index}`, name: `Fixture Vault ${index}` }),
  );
}

function latestFilter(fetchPage: ReturnType<typeof vi.fn>): VaultFilter | undefined {
  const calls = fetchPage.mock.calls as unknown as Array<[VaultFilter]>;
  return calls.length > 0 ? calls[calls.length - 1][0] : undefined;
}

describe('Vaults page states', () => {
  test('shows loading skeletons initially', async () => {
    render(<Vaults fetchVaults={mockSuccess([])} />);
    // Skeletons should be present immediately
    const skeletons = screen.getAllByTestId('skeleton');
    expect(skeletons.length).toBeGreaterThanOrEqual(3);
    // Wait for loading to finish (no data)
    await waitFor(() => expect(screen.queryByTestId('skeleton')).not.toBeInTheDocument());
  });

  test('shows empty state when no vaults', async () => {
    render(<Vaults fetchVaults={mockSuccess([])} />);
    await waitFor(() => screen.getByText(/You don’t have any vaults yet./i));
    expect(screen.getByRole('link', { name: /Create your first vault/i })).toBeInTheDocument();
  });

  test('shows data state when vaults exist', async () => {
    const mockData = [
      fixtureVault({ id: '1', name: 'Test Vault', status: 'active' as const }),
    ];
    render(<Vaults fetchVaults={mockSuccess(mockData)} />);
    await waitFor(() => screen.getByText('Test Vault'));
    expect(screen.getByText(/Test Vault/i)).toBeInTheDocument();
  });

  test('shows error state and can retry', async () => {
    const fetchMock = mockFailure();
    render(<Vaults fetchVaults={fetchMock} />);
    await waitFor(() => screen.getByText(/Failed to load vaults./i));
    const retryBtn = screen.getByRole('button', { name: /Retry/i });
    expect(retryBtn).toBeInTheDocument();
    // Mock success on retry
    fetchMock.mockImplementationOnce(() => Promise.resolve([]));
    userEvent.click(retryBtn);
    await waitFor(() => screen.getByText(/You don’t have any vaults yet./i));
  });
});

describe('Vaults fixture mode', () => {
  test('demo overlay vaults still appear alongside fixture rows', async () => {
    render(
      <Vaults
        fetchVaults={mockSuccess([fixtureVault({ id: '200', name: 'Replaced Row' })])}
        demoVaults={[
          fixtureVault({ id: '200', name: 'Demo Replacement' }),
          fixtureVault({ id: 'demo-9', name: 'Extra Demo Vault' }),
        ]}
      />,
    );

    await waitFor(() => screen.getByText('Extra Demo Vault'));
    expect(screen.getByText('Alpha Vault')).toBeInTheDocument();
    expect(screen.getByText('Gamma Fund')).toBeInTheDocument();
    expect(screen.queryByText('Replaced Row')).toBeNull();
    expect(screen.queryByText('Fixture Vault')).toBeNull();
  });

  test('paginates client-side across fixture pages', async () => {
    render(<Vaults fetchVaults={mockSuccess(manyFixtureVaults(30))} />);

    await waitFor(() => screen.getByText('Fixture Vault 0'));
    expect(screen.queryByText('Fixture Vault 12')).toBeNull();
    expect(screen.getByText('33 vaults found.')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: 'Go to next vaults page' }),
    );
    await waitFor(() => screen.getByText('Fixture Vault 12'));
    expect(screen.queryByText('Fixture Vault 0')).toBeNull();
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
  });

  test('a status filter with no matches explains itself instead of showing the empty-state copy', async () => {
    render(<Vaults fetchVaults={mockSuccess(manyFixtureVaults(3))} />);

    await waitFor(() => screen.getByText('Fixture Vault 0'));
    await userEvent.selectOptions(
      screen.getByLabelText('Filter vaults by status'),
      'cancelled',
    );
    await waitFor(() => screen.getByText(/No vaults match the current filters./i));
  });

  test('an out-of-range page resets to page 1 and updates the URL', async () => {
    let locationSearch = 'unset';

    function LocationProbe() {
      const location = useLocation();
      locationSearch = location.search;
      return null;
    }

    render(
      <MemoryRouter initialEntries={['/vaults?page=3']}>
        <Routes>
          <Route
            path="/vaults"
            element={
              <>
                <VaultsInner fetchVaults={mockSuccess(manyFixtureVaults(14))} />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => screen.getByText('Fixture Vault 0'));
    await waitFor(() => expect(locationSearch).not.toContain('page='));
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
  });
});

describe('Vaults API mode', () => {
  function pageOf(filter: VaultFilter): VaultsPage {
    const pageNumber = filter.page ?? 1;
    return {
      items: [
        {
          id: `api-${pageNumber}`,
          name: `API Page ${pageNumber}`,
          amount: 10,
          currency: 'USDC',
          status: 'active',
          deadline: '2025-08-08T00:00:00Z',
        },
      ],
      total: 30,
    };
  }

  test('translates URL state into server query params and drives Pagination from server totals', async () => {
    const fetchPage = vi.fn(
      (filter: VaultFilter) => Promise.resolve(pageOf(filter)) as Promise<VaultsPage>,
    );

    render(<Vaults mode="api" fetchVaultsPage={fetchPage} />);

    await waitFor(() => screen.getByText('API Page 1'));
    expect(fetchPage).toHaveBeenCalledTimes(1);
    const firstFilter = fetchPage.mock.calls[0][0] as VaultFilter;
    expect(firstFilter).toMatchObject({
      page: 1,
      pageSize: 12,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });

    expect(screen.getByText('30 vaults found.')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: 'Go to next vaults page' }),
    );
    await waitFor(() => screen.getByText('API Page 2'));
    expect(screen.queryByText('API Page 1')).toBeNull();
    expect((fetchPage.mock.calls[1][0] as VaultFilter).page).toBe(2);
  });

  test('changing the sort requests the mapped backend sort field and resets to page 1', async () => {
    const fetchPage = vi.fn(
      (filter: VaultFilter) => Promise.resolve(pageOf(filter)) as Promise<VaultsPage>,
    );

    render(<Vaults mode="api" fetchVaultsPage={fetchPage} />);
    await waitFor(() => screen.getByText('API Page 1'));
    await userEvent.click(
      screen.getByRole('button', { name: 'Go to next vaults page' }),
    );
    await waitFor(() => screen.getByText('API Page 2'));

    await userEvent.selectOptions(screen.getByLabelText('Sort vaults'), 'deadline');

    await waitFor(() => screen.getByText('API Page 1'));
    const lastCall = fetchPage.mock.calls[fetchPage.mock.calls.length - 1];
    const lastFilter = lastCall?.[0] as VaultFilter;
    expect(lastFilter).toMatchObject({ sortBy: 'endTimestamp', page: 1 });
  });

  test('status filters are sent to the server while search stays client-side on the loaded page', async () => {
    const fetchPage = vi.fn(() =>
      Promise.resolve({
        items: [
          {
            id: 'api-1',
            name: 'Alpha Reserve',
            amount: 1,
            currency: 'USDC',
            status: 'failed',
            deadline: '2025-08-08T00:00:00Z',
          },
          {
            id: 'api-2',
            name: 'Beta Vault',
            amount: 2,
            currency: 'USDC',
            status: 'failed',
            deadline: '2025-08-09T00:00:00Z',
          },
        ],
        total: 2,
      }) as Promise<VaultsPage>,
    );

    render(<Vaults mode="api" fetchVaultsPage={fetchPage} />);
    await waitFor(() => screen.getByText('Beta Vault'));

    await userEvent.selectOptions(
      screen.getByLabelText('Filter vaults by status'),
      'failed',
    );
    await waitFor(() =>
      expect((latestFilter(fetchPage)?.status)).toBe('failed'),
    );

    await userEvent.type(screen.getByLabelText('Search vaults'), 'beta');
    await waitFor(() => screen.getByText(/Search applies to the currently loaded page/i));
    await waitFor(() => screen.queryByText('Alpha Reserve') === null);
    expect(screen.getByText('Beta Vault')).toBeInTheDocument();
    // The backend has no search param, so no query param is forwarded for it.
    expect(latestFilter(fetchPage)?.search).toBeUndefined();
  });
});
