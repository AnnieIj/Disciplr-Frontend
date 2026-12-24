import { useEffect, useRef } from 'react';
import { X, ExternalLink, ShieldCheck } from 'lucide-react';
import { useWallet } from '../../context/WalletContext';
import { Modal } from '../Modal';
import { recordWalletTelemetry } from '../../utils/walletTelemetry';
import freighterLogo from './freighter-logo.svg';
import './wallet.css';
import { useT } from '../../i18n';

interface WalletSelectionModalProps {
    onClose: () => void;
}

export function WalletSelectionModal({ onClose }: WalletSelectionModalProps) {
    const t = useT();
    const { connect, cancelConnect, connectDemo, isConnecting, error, address } = useWallet();
    const isConnected = address !== null;

    const isMounted = useRef(true);
    const connectPending = useRef(false);

    useEffect(() => {
        isMounted.current = true;
        return () => {
            isMounted.current = false;
        };
    }, []);

    const handleConnect = async () => {
        if (connectPending.current) {
            recordWalletTelemetry({
                event: 'wallet.connect.ignored',
                ts: Date.now(),
                wallet: 'freighter',
                reason: 'button_pending',
            });
            return;
        }

        connectPending.current = true;
        try {
            const connected = await connect();
            if (isMounted.current && Boolean(connected)) {
                onClose();
            }
        } catch {
            return;
        } finally {
            if (isMounted.current) {
                connectPending.current = false;
            }
        }
    };

    const handleClose = () => {
        if (isConnecting) {
            cancelConnect();
        }
        onClose();
    };

    return (
        <Modal
            isOpen={true}
            onClose={handleClose}
            overlayClassName="wallet-modal-overlay"
            contentClassName="wallet-modal-content"
            ariaLabelledBy="wallet-modal-title"
        >
            <div className="wallet-modal-header">
                <h2 id="wallet-modal-title" className="wallet-modal-title">{t('wallet.modal.title')}</h2>
                <button className="wallet-close-btn" onClick={handleClose} aria-label={t('common.closeModal')}>
                    <X size={20} />
                </button>
            </div>

            {error && (
                <div className="wallet-error">
                    {error}
                </div>
            )}

            <div className="wallet-list">
                <button
                    className="wallet-option"
                    onClick={handleConnect}
                    aria-busy={connectPending.current || isConnecting}
                >
                    <div className="wallet-option-info">
                        <div className="wallet-icon">
                            <img src={freighterLogo} alt="Freighter logo" />
                        </div>
                        <span className="wallet-name">Freighter</span>
                    </div>
                    <span className="wallet-status">
                        {isConnecting ? <div className="loader" /> : isConnected ? t('wallet.freighter.connected') : t('wallet.freighter.available')}
                    </span>
                </button>

                {/* Albedo support is not yet implemented */}
                <button
                    className="wallet-option wallet-option-disabled"
                    disabled
                    aria-disabled="true"
                    title={t('wallet.albedo.title')}
                >
                    <div className="wallet-option-info">
                        <div className="wallet-icon">
                            <ShieldCheck size={20} color="var(--accent)" />
                        </div>
                        <span className="wallet-name">Albedo</span>
                    </div>
                    <span className="wallet-status wallet-coming-soon">{t('wallet.albedo.comingSoon')}</span>
                </button>
                <button
                    className="wallet-option"
                    onClick={() => { connectDemo(); onClose(); }}
                    title={t('wallet.demo.title')}
                >
                    <div className="wallet-option-info">
                        <div className="wallet-icon">
                            <ShieldCheck size={20} color="var(--accent)" />
                        </div>
                        <span className="wallet-name">{t('wallet.demo.name')}</span>
                    </div>
                    <span className="wallet-status">{t('wallet.demo.subtitle')}</span>
                </button>
            </div>

            <div className="wallet-help-section">
                <span className="wallet-help-text">{t('wallet.help.newToWeb3')}</span>
                <a
                    href="https://stellar.org/learn/wallets-to-store-send-and-receive-lumens"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="wallet-help-link"
                >
                    {t('wallet.help.whatIsWallet')} <ExternalLink size={12} style={{ display: 'inline', marginLeft: '4px' }} />
                </a>
            </div>
        </Modal>
    );
}
