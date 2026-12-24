import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LocaleProvider, useLocale } from '../../i18n/LocaleContext';
import { es } from '../../i18n/es';
import { en } from '../../i18n/en';
import { translate } from '../../i18n/translate';
import PendingValidations from '../PendingValidations';

function LanguageSwitch() {
  const { setLocale } = useLocale();
  return <button onClick={() => setLocale('en')}>English</button>;
}

// Keep this presentation regression independent of API transport and persistence.
const { verifierState } = vi.hoisted(() => ({ verifierState: {
  pendingValidations: [{
    id: 'locale-task', vaultName: 'Alpha', owner: 'GOWNER',
    amount: '10,000.0000001 USDC', deadline: '2030-06-15T12:00:00Z',
    status: 'pending', milestone: 'M1', criteria: [],
  }],
  validationHistory: [], pendingDecisions: {}, queueStatus: 'ready', queueError: null,
  loadQueue: vi.fn().mockResolvedValue(undefined), flushDecisions: vi.fn(),
  batchApprove: vi.fn(), batchReject: vi.fn(),
} }));
vi.mock('../../Zustand/Store', () => ({
  useVerifierStore: (selector: (state: typeof verifierState) => unknown) => selector(verifierState),
  getDecisionUndoMs: () => 0,
}));
vi.mock('../../hooks/useOnRecovered', () => ({ useOnRecovered: vi.fn() }));

describe('Spanish verifier queue', () => {
  it('translates queue navigation, selection, plural counts and confirmation controls', async () => {
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="es" catalogs={{ es }}>
      <MemoryRouter><LanguageSwitch /><PendingValidations /></MemoryRouter>
    </LocaleProvider>);
    expect(screen.getByRole('heading', { name: es['verifier.queue.title'] })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: en['verifier.queue.title'] })).not.toBeInTheDocument();
    expect(screen.getByText('10.000,0000001 USDC')).toBeInTheDocument();
    expect(screen.getByText('15 jun 2030')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: es['verifier.queue.selectAll'] }));
    expect(screen.getByText('1 tarea seleccionada')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: es['verifier.batch.approve'] }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(translate('es', 'common.affectedValidations', { count: 1 }, { en, es }))).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: translate('es', 'common.confirmDecision', { decision: es['common.approve'] }, { en, es }) })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: es['common.cancel'] }));
    await user.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByRole('heading', { name: en['verifier.queue.title'] })).toBeInTheDocument();
    expect(screen.getByText('10,000.0000001 USDC')).toBeInTheDocument();
    expect(screen.getByText('Jun 15, 2030')).toBeInTheDocument();
  });
});
