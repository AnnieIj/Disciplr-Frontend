import { act, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LocaleProvider, useLocale, useT } from '../../i18n';
import { es } from '../../i18n/es';
import { MASTER_VAULTS } from '../../fixtures/vaults';
import { useVaultActions } from '../../hooks/useVaultActions';
import { submitVaultAction } from '../../services/vaultService';
import { ActionButton } from '../vault/ActionButton';
import { FundReleaseStatus } from '../FundReleaseStatus';
import type { ReactNode } from 'react';

vi.mock('../../context/WalletContext', () => ({ useWallet: () => ({ network: 'TESTNET' }) }));
vi.mock('../../services/vaultService', () => ({ submitVaultAction: vi.fn() }));

function Spanish({ children }: { children: ReactNode }) {
  return <LocaleProvider initialLocale="es" catalogs={{ es }}>{children}</LocaleProvider>;
}

describe('vault detail locale changes', () => {
  it('resolves an already-open confirmation and a submission error when the locale changes', async () => {
    const vault = MASTER_VAULTS['1'];
    vi.mocked(submitVaultAction).mockRejectedValueOnce(new Error('private transport details'));
    const { result } = renderHook(() => ({
      actions: useVaultActions(vault, { walletAddress: vault.creatorAddress, walletNetwork: 'TESTNET' }),
      locale: useLocale(),
    }), { wrapper: Spanish });
    act(() => result.current.actions.handleActionClick('validate_milestone'));
    expect(result.current.actions.activeActionConfig?.title).toBe('Validar hito');
    await act(() => result.current.actions.handleActionConfirm());
    expect(result.current.actions.actionError).toBe('No se pudo enviar la acción. Inténtalo de nuevo.');
    act(() => result.current.locale.setLocale('en'));
    expect(result.current.actions.activeActionConfig?.title).toBe('Validate Milestone');
    expect(result.current.actions.actionError).toBe('The action could not be submitted. Please try again.');
    expect(result.current.actions.actionError).not.toContain('private');
  });

  it('renders denial codes as Spanish UI text', () => {
    render(<Spanish><ActionButton action="cancel_vault" label="Cancelar bóveda" color="red"
      auth={{ allowed: false, reasons: ['creator-only'] }} onClick={() => {}} /></Spanish>);
    expect(screen.getByRole('button', { name: 'Cancelar bóveda' })).toBeDisabled();
    expect(screen.getByText('La billetera conectada no está autorizada para cancelar esta bóveda. Solo el creador de la bóveda puede hacerlo.')).toBeInTheDocument();
  });

  it('renders preloaded Spanish amounts and timestamps and refreshes them on a locale switch', () => {
    function View() {
      const { setLocale } = useLocale();
      return <><button onClick={() => setLocale('en')}>English</button><FundReleaseStatus
        outcome="released" amount={1234.5} currency="USDC" network="TESTNET"
        destinationAddress={MASTER_VAULTS['1'].successAddress}
        transaction={{ timestamp: '2026-03-01T12:00:00Z', hash: 'a'.repeat(64) }} /></>;
    }
    render(<Spanish><View /></Spanish>);
    expect(screen.getByText('1.234,50 USDC')).toBeInTheDocument();
    const spanishDate = new Intl.DateTimeFormat('es', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(new Date('2026-03-01T12:00:00Z'));
    expect(screen.getByText(spanishDate)).toBeInTheDocument();
    act(() => screen.getByRole('button', { name: 'English' }).click());
    expect(screen.getByText('1,234.50 USDC')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Fund settlement status: Funds released' })).toBeInTheDocument();
  });

  it.each([[1, '1 hito'], [2, '2 hitos']])('uses plural forms for %s milestones', (count, expected) => {
    function Count() { const t = useT(); return <p>{t('vault.detail.milestoneCount', { count })}</p>; }
    render(<Spanish><Count /></Spanish>);
    expect(screen.getByText(expected)).toBeInTheDocument();
  });
});
