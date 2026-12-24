import { vi, describe, beforeEach, it, expect } from 'vitest';
import type { BalanceStatus } from '@/context/WalletContext';
import { render, screen, fireEvent } from '@testing-library/react';
import { WalletDropdown } from '../WalletDropdown';
import { LocaleProvider } from '../../../i18n';
import { es } from '../../../i18n/es';

// ── Wallet context mock ───────────────────────────────────────────────────────

const walletState = vi.hoisted(() => ({
    address: 'GABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890' as string | null,
    balance: '42.0000000' as string | null,
    balanceStatus: 'success' as BalanceStatus,
    balanceError: null as string | null,
    network: 'TESTNET' as 'TESTNET' | 'PUBLIC' | null,
    disconnect: vi.fn(),
}));

vi.mock('@/context/WalletContext', () => ({
    useWallet: () => walletState,
}));

// ── Clipboard mock ────────────────────────────────────────────────────────────

vi.mock('../../../hooks/useCopyToClipboard', () => ({
    useCopyToClipboard: () => ({
        status: 'idle' as const,
        copy: vi.fn(),
        reset: vi.fn(),
    }),
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

function renderDropdown(locale: 'en' | 'es' = 'en') {
    const onClose = vi.fn();
    const onSwitch = vi.fn();
    const catalogs = locale === 'es' ? { en: undefined as never, es } : undefined;
    const result = render(
        <LocaleProvider initialLocale={locale} catalogs={catalogs}>
            <WalletDropdown onClose={onClose} onSwitch={onSwitch} />
        </LocaleProvider>
    );
    return { onClose, onSwitch, ...result };
}

// ── English suite ─────────────────────────────────────────────────────────────

describe('WalletDropdown (en)', () => {
    beforeEach(() => {
        walletState.address = 'GABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890';
        walletState.balance = '42.0000000';
        walletState.balanceStatus = 'success';
        walletState.balanceError = null;
        walletState.network = 'TESTNET';
        walletState.disconnect = vi.fn();
    });

    it('renders nothing when address is null', () => {
        walletState.address = null;
        const { container } = renderDropdown();
        expect(container).toBeEmptyDOMElement();
    });

    it('renders the copy address button with correct accessible name', () => {
        renderDropdown();
        expect(screen.getByRole('menuitem', { name: 'Copy address' })).toBeInTheDocument();
    });

    it('renders View on Stellar Explorer button', () => {
        renderDropdown();
        expect(screen.getByText('View on Stellar Explorer')).toBeInTheDocument();
    });

    it('renders Switch Wallet button', () => {
        renderDropdown();
        expect(screen.getByText('Switch Wallet')).toBeInTheDocument();
    });

    it('renders Disconnect button', () => {
        renderDropdown();
        expect(screen.getByRole('menuitem', { name: 'Disconnect' })).toBeInTheDocument();
    });

    it('calls onSwitch when Switch Wallet is clicked', () => {
        const { onSwitch } = renderDropdown();
        fireEvent.click(screen.getByText('Switch Wallet'));
        expect(onSwitch).toHaveBeenCalledTimes(1);
    });

    it('calls disconnect and onClose when Disconnect is clicked', () => {
        const { onClose } = renderDropdown();
        fireEvent.click(screen.getByRole('menuitem', { name: 'Disconnect' }));
        expect(walletState.disconnect).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('shows the balance when balanceStatus is success', () => {
        renderDropdown();
        expect(screen.getByText('42.0000000')).toBeInTheDocument();
    });

    it('shows "Loading USDC balance" text when balanceStatus is loading', () => {
        walletState.balanceStatus = 'loading';
        renderDropdown();
        expect(screen.getByText('Loading USDC balance')).toBeInTheDocument();
    });

    it('shows "Balance unavailable" when balanceStatus is error', () => {
        walletState.balanceStatus = 'error';
        renderDropdown();
        expect(screen.getByText('Balance unavailable')).toBeInTheDocument();
    });

    it('shows "No USDC trustline on this network" when balanceStatus is no_trustline', () => {
        walletState.balanceStatus = 'no_trustline';
        renderDropdown();
        expect(screen.getByText('No USDC trustline on this network')).toBeInTheDocument();
    });
});

// ── Spanish suite ─────────────────────────────────────────────────────────────

describe('WalletDropdown (es) — Spanish render', () => {
    beforeEach(() => {
        walletState.address = 'GABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890';
        walletState.balance = '42.0000000';
        walletState.balanceStatus = 'success';
        walletState.balanceError = null;
        walletState.network = 'TESTNET';
        walletState.disconnect = vi.fn();
    });

    it('renders the Disconnect menu item in Spanish', () => {
        renderDropdown('es');
        // The Spanish translation for wallet.dropdown.disconnect is "Desconectar"
        expect(screen.getByRole('menuitem', { name: 'Desconectar' })).toBeInTheDocument();
    });

    it('renders Copy address button in Spanish', () => {
        renderDropdown('es');
        expect(screen.getByRole('menuitem', { name: 'Copiar dirección' })).toBeInTheDocument();
    });

    it('renders View on Explorer in Spanish', () => {
        renderDropdown('es');
        expect(screen.getByText('Ver en Stellar Explorer')).toBeInTheDocument();
    });

    it('renders Switch Wallet in Spanish', () => {
        renderDropdown('es');
        expect(screen.getByText('Cambiar billetera')).toBeInTheDocument();
    });

    it('calls disconnect and onClose when Spanish Disconnect item is clicked', () => {
        const { onClose } = renderDropdown('es');
        fireEvent.click(screen.getByRole('menuitem', { name: 'Desconectar' }));
        expect(walletState.disconnect).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
