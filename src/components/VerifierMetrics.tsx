import { formatNumber, formatPercent } from '../utils/format';
import { useLocale, useT } from '../i18n/LocaleContext';
import React from 'react';
import { useVerifierStore } from '../Zustand/Store';
import { computeVerifierMetrics } from '../utils/verifierMetrics';
import { useCurrentTime } from '../hooks/useCurrentTime';

// Color tokens are global CSS variables (no import needed) — same pattern as
// StatusChip.tsx and VerifierDashboard.tsx in this codebase.

interface MetricCardProps {
  label: string;
  value: string;
  accentColor: string;
  ariaLabel: string;
}

const MetricCard: React.FC<MetricCardProps> = ({ label, value, accentColor, ariaLabel }) => (
  <div
    aria-label={ariaLabel}
    style={{
      background: 'var(--bg)',
      border: `1px solid var(--border)`,
      borderLeft: `4px solid ${accentColor}`,
      borderRadius: 'var(--radius-md)',
      padding: '1.25rem 1.5rem',
      boxShadow: 'var(--shadow-level-1)',
      display: 'flex',
      flexDirection: 'column',
      gap: '0.25rem',
    }}
  >
    <p
      style={{
        margin: 0,
        fontSize: '0.75rem',
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        color: 'var(--muted)',
      }}
    >
      {label}
    </p>
    <p
      style={{
        margin: 0,
        fontSize: '2rem',
        fontWeight: 700,
        color: 'var(--text)',
        lineHeight: 1.1,
      }}
    >
      {value}
    </p>
  </div>
);

const VerifierMetrics: React.FC = () => {
  const t = useT();
  const { locale } = useLocale();
  const pendingValidations = useVerifierStore((state) => state.pendingValidations);
  const validationHistory = useVerifierStore((state) => state.validationHistory);
  const now = useCurrentTime();

  const { approvalRate, overdueCount, urgentCount, totalResolved } =
    computeVerifierMetrics(pendingValidations, validationHistory, now);

  const approvalDisplay = formatPercent(approvalRate * 100, 0, locale);

  return (
    <section
      aria-label={t('verifier.metrics.region')}
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: '1rem',
        marginBottom: '1.5rem',
      }}
    >
      <MetricCard
        label={t('verifier.metrics.rate')}
        value={approvalDisplay}
        accentColor="var(--success)"
        ariaLabel={t('verifier.metrics.rateLabel', { count: Math.round(approvalRate * 100) })}
      />
      <MetricCard
        label={t('verifier.metrics.overdue')}
        value={formatNumber(overdueCount, undefined, locale)}
        accentColor="var(--danger)"
        ariaLabel={t('verifier.metrics.overdueLabel', { count: overdueCount })}
      />
      <MetricCard
        label={t('verifier.metrics.urgent')}
        value={formatNumber(urgentCount, undefined, locale)}
        accentColor="var(--warning)"
        ariaLabel={t('verifier.metrics.urgentLabel', { count: urgentCount })}
      />
      <MetricCard
        label={t('verifier.metrics.resolved')}
        value={formatNumber(totalResolved, undefined, locale)}
        accentColor="var(--accent)"
        ariaLabel={t('verifier.metrics.resolvedLabel', { count: totalResolved })}
      />
    </section>
  );
};

export default VerifierMetrics;
