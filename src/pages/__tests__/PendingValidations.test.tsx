import { translate } from '../../i18n/translate';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import PendingValidations from '../PendingValidations';
import {
  getInitialVerifierQueueState,
  useVerifierStore,
  type ValidationDecisionOutcome,
  type ValidationTask,
  __setDecisionUndoMsForTests,
} from '../../Zustand/Store';
import { initialPending } from '../../fixtures/validations';
import { parsePendingQuery } from '../../utils/pendingQuery';

const { mockDownloadCsv, mockListPendingValidations } = vi.hoisted(() => ({
  mockDownloadCsv: vi.fn(),
  mockListPendingValidations: vi.fn(),
}));

vi.mock('../../utils/csv', async () => {
  const actual = await vi.importActual('../../utils/csv');
  return { ...actual, downloadCsv: mockDownloadCsv };
});

vi.mock('../../services/vaultService', async () => {
  const actual = await vi.importActual('../../services/vaultService');
  return { ...actual, listPendingValidations: mockListPendingValidations };
});

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="location-display">{location.pathname + location.search}</div>;
}

const mockTasks: ValidationTask[] = [
  {
    id: 'v-1',
    vaultName: 'Alpha Fund',
    owner: '0xAAAA1111',
    amount: '10,000 USDC',
    deadline: '2026-06-15',
    status: 'pending',
    milestone: 'Phase 1',
    criteria: ['Criteria 1'],
  },
  {
    id: 'v-2',
    vaultName: 'Beta Vault',
    owner: '0xBBBB2222',
    amount: '50,000 USDC',
    deadline: '2026-05-10',
    status: 'pending',
    milestone: 'Phase 2',
    criteria: ['Criteria 2'],
  },
  {
    id: 'v-3',
    vaultName: 'Gamma Capital',
    owner: '0xCCCC3333',
    amount: '5,000 USDC',
    deadline: '2026-07-20',
    status: 'pending',
    milestone: 'Phase 1',
    criteria: ['Criteria 3'],
  },
];

function renderPage(initialEntry = '/verifier/queue') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <PendingValidations />
      <LocationDisplay />
    </MemoryRouter>,
  );
}

describe('PendingValidations URL-synced view', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    __setDecisionUndoMsForTests(0);
    useVerifierStore.setState({
      pendingValidations: [...mockTasks],
      validationHistory: [],
      queueStatus: 'ready',
      queueError: null,
      pendingDecisions: {},
      bulkProgress: null,
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    __setDecisionUndoMsForTests(null);
  });

  it('restores exact view from URL search parameters on initial load', () => {
    renderPage(
      '/verifier/queue?q=Alpha&milestone=Phase%201&sort=amount&dir=desc',
    );

    const searchInput = screen.getByLabelText(/search by vault name or owner/i) as HTMLInputElement;
    expect(searchInput.value).toBe('Alpha');

    const milestoneSelect = screen.getByLabelText(/filter by milestone/i) as HTMLSelectElement;
    expect(milestoneSelect.value).toBe('Phase 1');

    const sortSelect = screen.getByLabelText(/sort by/i) as HTMLSelectElement;
    expect(sortSelect.value).toBe('amount');

    expect(screen.getByRole('button', { name: /sort direction: descending/i })).toBeInTheDocument();

    // Only Alpha Fund matches query 'Alpha' and milestone 'Phase 1'
    expect(screen.getByText('Alpha Fund')).toBeInTheDocument();
    expect(screen.queryByText('Beta Vault')).not.toBeInTheDocument();
    expect(screen.queryByText('Gamma Capital')).not.toBeInTheDocument();
  });

  it('falls back safely to default state when URL has invalid/unknown params', () => {
    renderPage('/verifier/queue?sort=bogus&dir=up');

    const searchInput = screen.getByLabelText(/search by vault name or owner/i) as HTMLInputElement;
    expect(searchInput.value).toBe('');

    const milestoneSelect = screen.getByLabelText(/filter by milestone/i) as HTMLSelectElement;
    expect(milestoneSelect.value).toBe('');

    const sortSelect = screen.getByLabelText(/sort by/i) as HTMLSelectElement;
    expect(sortSelect.value).toBe('deadline');

    expect(screen.getByRole('button', { name: /sort direction: ascending/i })).toBeInTheDocument();

    // All items displayed sorted by deadline asc: Beta (May 10) -> Alpha (June 15) -> Gamma (July 20)
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText('Beta Vault')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Alpha Fund')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Gamma Capital')).toBeInTheDocument();
  });

  it('typing in search updates the URL query string using replace', () => {
    renderPage('/verifier/queue');

    const searchInput = screen.getByLabelText(/search by vault name or owner/i);
    fireEvent.change(searchInput, { target: { value: 'Beta' } });

    expect(screen.getByTestId('location-display')).toHaveTextContent('q=Beta');
    expect(screen.getByText('Beta Vault')).toBeInTheDocument();
    expect(screen.queryByText('Alpha Fund')).not.toBeInTheDocument();
  });

  it('changing milestone filter updates the URL query string', () => {
    renderPage('/verifier/queue');

    const milestoneSelect = screen.getByLabelText(/filter by milestone/i);
    fireEvent.change(milestoneSelect, { target: { value: 'Phase 2' } });

    expect(screen.getByTestId('location-display')).toHaveTextContent('milestone=Phase+2');
    expect(screen.getByText('Beta Vault')).toBeInTheDocument();
    expect(screen.queryByText('Alpha Fund')).not.toBeInTheDocument();
  });

  it('changing sort dropdown updates the URL query string using push', () => {
    renderPage('/verifier/queue');

    const sortSelect = screen.getByLabelText(/sort by/i);
    fireEvent.change(sortSelect, { target: { value: 'amount' } });

    expect(screen.getByTestId('location-display')).toHaveTextContent('sort=amount');
    // amount ascending: Gamma (5,000) -> Alpha (10,000) -> Beta (50,000)
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0]).getByText('Gamma Capital')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Alpha Fund')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Beta Vault')).toBeInTheDocument();
  });

  it('clicking sort direction button updates the URL query string', () => {
    renderPage('/verifier/queue');

    const dirButton = screen.getByRole('button', { name: /sort direction: ascending/i });
    fireEvent.click(dirButton);

    expect(screen.getByTestId('location-display')).toHaveTextContent('dir=desc');
    expect(screen.getByRole('button', { name: /sort direction: descending/i })).toBeInTheDocument();
    // deadline desc: Gamma (July 20) -> Alpha (June 15) -> Beta (May 10)
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0]).getByText('Gamma Capital')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Alpha Fund')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Beta Vault')).toBeInTheDocument();
  });

  it('clicking sortable table headers updates sort key and toggles direction in URL', () => {
    renderPage('/verifier/queue');

    // Click "Amount at Stake" column header button
    const amountHeaderBtn = screen.getByRole('button', { name: /sort amount at stake column/i });
    fireEvent.click(amountHeaderBtn);

    expect(screen.getByTestId('location-display')).toHaveTextContent('sort=amount');

    // Click again to toggle direction to desc
    fireEvent.click(amountHeaderBtn);
    expect(screen.getByTestId('location-display')).toHaveTextContent('sort=amount&dir=desc');
  });

  it('selection resets when filters change (search or milestone)', () => {
    renderPage('/verifier/queue');

    // Select Alpha Fund
    const alphaCheckbox = screen.getByLabelText(/select alpha fund/i);
    fireEvent.click(alphaCheckbox);
    expect(alphaCheckbox).toBeChecked();
    expect(screen.getByText(translate('en', 'verifier.batch.selected', { count: 1 }))).toBeInTheDocument();

    // Type in search -> selection must reset
    const searchInput = screen.getByLabelText(/search by vault name or owner/i);
    fireEvent.change(searchInput, { target: { value: 'Alpha' } });
    expect(screen.getByText(translate('en', 'verifier.batch.selected', { count: 0 }))).toBeInTheDocument();

    // Select Alpha Fund again
    const alphaCheckboxAfterSearch = screen.getByLabelText(/select alpha fund/i);
    fireEvent.click(alphaCheckboxAfterSearch);
    expect(screen.getByText(translate('en', 'verifier.batch.selected', { count: 1 }))).toBeInTheDocument();

    // Change milestone -> selection must reset
    const milestoneSelect = screen.getByLabelText(/filter by milestone/i);
    fireEvent.change(milestoneSelect, { target: { value: 'Phase 1' } });
    expect(screen.getByText(translate('en', 'verifier.batch.selected', { count: 0 }))).toBeInTheDocument();
  });

  it('selection does NOT reset when sort changes', () => {
    renderPage('/verifier/queue');

    // Select Beta Vault
    const betaCheckbox = screen.getByLabelText(/select beta vault/i);
    fireEvent.click(betaCheckbox);
    expect(screen.getByText(translate('en', 'verifier.batch.selected', { count: 1 }))).toBeInTheDocument();

    // Change sort key to amount
    const sortSelect = screen.getByLabelText(/sort by/i);
    fireEvent.change(sortSelect, { target: { value: 'amount' } });

    // Selection remains 1
    expect(screen.getByText(translate('en', 'verifier.batch.selected', { count: 1 }))).toBeInTheDocument();
  });

  it('shows "All caught up!" when queue is empty', () => {
    useVerifierStore.setState({
      pendingValidations: [],
      validationHistory: [],
    });
    renderPage('/verifier/queue');

    expect(screen.getByText('All caught up!')).toBeInTheDocument();
    expect(screen.getByText(/no pending validations in your queue/i)).toBeInTheDocument();
  });

  it('shows "No results found" when filters do not match any validations', () => {
    renderPage('/verifier/queue?q=nonexistent');

    expect(screen.getByText('No results found')).toBeInTheDocument();
    expect(
      screen.getByText(/no validations match your search filters/i),
    ).toBeInTheDocument();
  });

  describe('CSV export', () => {
    it('exports all visible rows in current sort order with pending-validations.csv filename', () => {
      renderPage();
      const exportButton = screen.getByRole('button', {
        name: /Export CSV of filtered pending validations/i,
      });
      expect(exportButton).not.toBeDisabled();

      fireEvent.click(exportButton);

      expect(mockDownloadCsv).toHaveBeenCalledTimes(1);
      const [csv, filename] = mockDownloadCsv.mock.calls[0];
      expect(filename).toBe('pending-validations.csv');

      const lines = csv.split('\r\n');
      // Default sort is deadline asc: v-2 (2026-06-20), v-1 (2026-07-01), v-3 (2026-07-10)
      expect(lines).toHaveLength(4);
      expect(lines[0]).toBe('ID,Status,Vault Name,Owner,Amount,Deadline,Milestone,Notes');
      expect(lines[1]).toContain('v-2');
      expect(lines[2]).toContain('v-1');
      expect(lines[3]).toContain('v-3');
    });

    it('exports rows in updated sort order when sort direction is toggled', () => {
      renderPage();
      fireEvent.click(screen.getByRole('button', { name: /Sort direction:/i }));
      fireEvent.click(
        screen.getByRole('button', { name: /Export CSV of filtered pending validations/i }),
      );

      expect(mockDownloadCsv).toHaveBeenCalledTimes(1);
      const [csv, filename] = mockDownloadCsv.mock.calls[0];
      expect(filename).toBe('pending-validations.csv');

      const lines = csv.split('\r\n');
      // Deadline desc: v-3 (2026-07-10), v-1 (2026-07-01), v-2 (2026-06-20)
      expect(lines).toHaveLength(4);
      expect(lines[1]).toContain('v-3');
      expect(lines[2]).toContain('v-1');
      expect(lines[3]).toContain('v-2');
    });

    it('exports only currently visible filtered rows', () => {
      renderPage();
      const milestoneSelect = screen.getByLabelText(/Filter by Milestone/i) as HTMLSelectElement;
      fireEvent.change(milestoneSelect, { target: { value: 'Phase 1' } });

      fireEvent.click(
        screen.getByRole('button', { name: /Export CSV of filtered pending validations/i }),
      );

      expect(mockDownloadCsv).toHaveBeenCalledTimes(1);
      const [csv, filename] = mockDownloadCsv.mock.calls[0];
      expect(filename).toBe('pending-validations.csv');

      const lines = csv.split('\r\n');
      expect(lines).toHaveLength(3);
      expect(lines[1]).toContain('v-1');
      expect(lines[2]).toContain('v-3');
    });

    it('disables Export CSV button when search matches nothing', () => {
      renderPage();
      const searchInput = screen.getByLabelText(/Search by Vault Name or Owner/i) as HTMLInputElement;
      fireEvent.change(searchInput, { target: { value: 'NonExistentVault' } });

      const exportButton = screen.getByRole('button', {
        name: /Export CSV of filtered pending validations/i,
      });
      expect(exportButton).toBeDisabled();

      fireEvent.click(exportButton);
      expect(mockDownloadCsv).not.toHaveBeenCalled();
    });

    it('disables Export CSV button when pending queue is empty', () => {
      useVerifierStore.setState({ pendingValidations: [], validationHistory: [] });
      renderPage();

      const exportButton = screen.getByRole('button', {
        name: /Export CSV of filtered pending validations/i,
      });
      expect(exportButton).toBeDisabled();

      fireEvent.click(exportButton);
      expect(mockDownloadCsv).not.toHaveBeenCalled();
    });
  });

  describe('API mode loading, error, and retry states', () => {
    it('shows skeleton with no fixture vault names while listPendingValidations is pending', () => {
      vi.stubEnv('VITE_API', 'https://api.test/api');
      mockListPendingValidations.mockImplementation(() => new Promise(() => {}));
      useVerifierStore.setState({
        ...getInitialVerifierQueueState(),
        validationHistory: [],
      });

      renderPage('/verifier/queue');

      expect(screen.getByLabelText(/loading pending validations/i)).toBeInTheDocument();
      expect(screen.queryByText('All caught up!')).not.toBeInTheDocument();
      for (const fixture of initialPending) {
        expect(screen.queryByText(fixture.vaultName)).not.toBeInTheDocument();
      }
    });

    it('renders alert on load failure and retries when clicking Retry', async () => {
      vi.stubEnv('VITE_API', 'https://api.test/api');
      mockListPendingValidations.mockRejectedValueOnce(new Error('500 for vault-99 0x1234'));
      useVerifierStore.setState({
        ...getInitialVerifierQueueState(),
        validationHistory: [],
      });

      renderPage('/verifier/queue');

      const alert = await screen.findByRole('alert');
      expect(alert).toBeInTheDocument();
      expect(alert.textContent).not.toContain('vault-99');
      expect(alert.textContent).not.toContain('0x1234');
      expect(screen.queryByText('All caught up!')).not.toBeInTheDocument();

      let resolveRetry!: (tasks: ValidationTask[]) => void;
      mockListPendingValidations.mockImplementationOnce(
        () =>
          new Promise<ValidationTask[]>((resolve) => {
            resolveRetry = resolve;
          }),
      );

      fireEvent.click(within(alert).getByRole('button', { name: /retry/i }));

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByLabelText(/loading pending validations/i)).toBeInTheDocument();
      expect(mockListPendingValidations).toHaveBeenLastCalledWith({ force: true });

      resolveRetry([]);
      await waitFor(() => {
        expect(screen.getByText('All caught up!')).toBeInTheDocument();
      });
    });

    it('keeps the last good queue and shows alert above it on a failed forced refresh', async () => {
      vi.stubEnv('VITE_API', 'https://api.test/api');
      mockListPendingValidations.mockRejectedValueOnce(new Error('network error'));
      useVerifierStore.setState({
        pendingValidations: [mockTasks[0]],
        validationHistory: [],
        queueStatus: 'ready',
        queueError: null,
      });

      renderPage('/verifier/queue');

      const alert = await screen.findByRole('alert');
      expect(alert).toBeInTheDocument();
      expect(screen.getByText('Alpha Fund')).toBeInTheDocument();
    });
  });

  describe('Batch submission summary', () => {
    type BatchFn = (
      ids: string[],
      notes?: string,
    ) => Promise<ValidationDecisionOutcome[]>;

    const approveAll = (notes = 'Batch approved.') => {
      fireEvent.click(screen.getByRole('checkbox', { name: /Select all validations/i }));
      fireEvent.click(screen.getByRole('button', { name: /Approve Selected/i }));
      const dialog = screen.getByRole('dialog');
      fireEvent.change(screen.getByLabelText(/Verification Notes/i), {
        target: { value: notes },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: /Confirm Approve/i }));
    };

    it('shows "N approved, M failed" and keeps only the failing rows selected', async () => {
      const outcomes: ValidationDecisionOutcome[] = [
        { id: 'v-1', ok: true },
        { id: 'v-2', ok: true },
        { id: 'v-3', ok: false, error: 'HTTP 409 Conflict' },
      ];
      const batchFn = (async () => outcomes) as unknown as BatchFn;
      useVerifierStore.setState({ batchApprove: batchFn, batchReject: batchFn });

      renderPage('/verifier/queue');
      approveAll();

      await waitFor(() => {
        expect(screen.getByTestId('batch-summary')).toHaveTextContent('2 approved, 1 failed');
      });

      // The failed row is re-selected; succeeded rows are deselected.
      await waitFor(() => {
        expect(screen.getByLabelText(/Select Gamma Capital/i)).toBeChecked();
      });
      expect(screen.getByLabelText(/Select Alpha Fund/i)).not.toBeChecked();
      expect(screen.getByLabelText(/Select Beta Vault/i)).not.toBeChecked();
      // Bar still shows exactly the failed row as selected.
      expect(screen.getByText('1 selected')).toBeInTheDocument();
    });

    it('shows a success-only summary when every item is approved', async () => {
      const batchFn = (async () =>
        mockTasks.map((t) => ({ id: t.id, ok: true }))) as unknown as BatchFn;
      useVerifierStore.setState({ batchApprove: batchFn, batchReject: batchFn });

      renderPage('/verifier/queue');
      approveAll();

      await waitFor(() => {
        expect(screen.getByTestId('batch-summary')).toHaveTextContent('3 approved');
      });
      expect(screen.getByText('0 selected')).toBeInTheDocument();
    });
  });
});
