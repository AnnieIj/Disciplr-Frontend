import { useState } from 'react';
import { useWallet } from '../context/WalletContext';
import { USDC_ISSUERS } from '../utils/horizon';
import { useT } from '../i18n';

export function TrustlineBanner() {
  const t = useT();
  const { address, network, balanceStatus } = useWallet();
  const [dismissed, setDismissed] = useState(false);

  if (!address || balanceStatus !== 'no_trustline' || dismissed) return null;

  const issuer = network ? USDC_ISSUERS[network] : '';

  return (
    <div
      role="alert"
      style={{
        background: 'var(--warning)',
        color: 'var(--surface)',
        padding: '0.75rem 1rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
        flexWrap: 'wrap',
      }}
    >
      <span>
        {t('banner.trustline.prefix')} <strong>{issuer}</strong>{' '}
        {t('banner.trustline.suffix')}
      </span>
      <button
        type="button"
        aria-label={t('banner.trustline.dismissAria')}
        onClick={() => setDismissed(true)}
        style={{
          background: 'transparent',
          border: 'none',
          color: 'var(--surface)',
          cursor: 'pointer',
          fontWeight: 600,
          fontSize: '1rem',
          lineHeight: 1,
        }}
      >
        ✕
      </button>
    </div>
  );
}
