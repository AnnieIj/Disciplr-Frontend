import { useState, useEffect, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useWallet } from '../../context/WalletContext';
import { Skeleton } from '../Skeleton';
import './wallet-balance-chip.css';
import { useT } from '../../i18n';


export function WalletBalanceChip() {
    const t = useT();
    const { address, balance, balanceStatus } = useWallet();
    const lastBalanceRef = useRef<{ address: string; balance: string } | null>(null);

    useEffect(() => {
        if (address && balance && balanceStatus !== 'error') {
            lastBalanceRef.current = { address, balance };
        }
    }, [address, balance, balanceStatus]);

    const previousBalance =
        balance && address
            ? balance
            : lastBalanceRef.current?.address === address
              ? lastBalanceRef.current.balance
              : null;

    if (!address || balanceStatus === 'idle') return null;

    if (balanceStatus === 'loading') {
        return (
            <div
                className="wallet-balance-chip"
                data-testid="wallet-balance-chip"
                role="status"
                aria-label={t('wallet.balance.loading')}
            >
                <Skeleton className="wallet-balance-skeleton" />
            </div>
        );
    }

    if (balanceStatus === 'error') {
        if (previousBalance) {
            return (
                <div
                    className="wallet-balance-chip wallet-balance-chip--error wallet-balance-chip--stale"
                    data-testid="wallet-balance-chip"
                    role="status"
                    title={t('wallet.balance.staleTitle')}
                >
                    <AlertTriangle className="wallet-balance-warning-icon" size={14} aria-hidden="true" />
                    <span className="wallet-balance-value">{previousBalance}</span>
                    <span className="wallet-balance-currency">USDC</span>
                    <span className="visually-hidden">{t('wallet.balance.staleHint')}</span>
                </div>
            );
        }

        return (
            <div
                className="wallet-balance-chip wallet-balance-chip--error"
                data-testid="wallet-balance-chip"
                role="status"
                aria-label={t('wallet.balance.unavailable')}
                title={t('wallet.balance.unavailable')}
            >
                <AlertTriangle className="wallet-balance-warning-icon" size={14} aria-hidden="true" />
                <span className="wallet-balance-value">{t('wallet.balance.unavailable')}</span>
            </div>
        );
    }

    if (balanceStatus === 'no_trustline') {
        return (
            <div
                className="wallet-balance-chip wallet-balance-chip--no-trustline"
                data-testid="wallet-balance-chip"
                title={t('wallet.balance.noTrustlineTitle')}
            >
                <span className="wallet-balance-value">0.00</span>
                <span className="wallet-balance-currency">USDC</span>
            </div>
        );
    }

    // balanceStatus === 'success'
    return (
        <div className="wallet-balance-chip" data-testid="wallet-balance-chip">
            <span className="wallet-balance-value">{balance}</span>
            <span className="wallet-balance-currency">USDC</span>
        </div>
    );
}
