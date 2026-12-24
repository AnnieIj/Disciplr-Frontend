import { formatNumber, formatPercent } from '../utils/format';
import { useLocale, useT } from '../i18n/LocaleContext';
import React from 'react';
import { Text } from './Text';
import { type VerifierMetrics } from '../utils/verifierMetrics';

export interface VerifierMetricsBarProps {
  metrics: VerifierMetrics;
}

type Tone = 'success' | 'info' | 'warning' | 'danger';

const TONE_COLOR: Record<Tone, string> = {
  success: 'var(--success)',
  info: 'var(--text)',
  warning: 'var(--warning)',
  danger: 'var(--danger)',
};

interface MetricCellProps {
  label: string;
  value: string;
  tone: Tone;
  description?: string;
}

function MetricCell({ label, value, tone, description }: MetricCellProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-col px-4 py-3 flex-1 min-w-0"
    >
      <Text role="caption" as="span" style={{ color: 'var(--muted)' }}>
        {label}
      </Text>
      <Text
        role="title"
        as="span"
        className="font-semibold mt-1"
        style={{ color: TONE_COLOR[tone] }}
      >
        {value}
      </Text>
      {description && (
        <Text
          role="caption"
          as="span"
          className="mt-1"
          style={{ color: 'var(--muted)' }}
        >
          {description}
        </Text>
      )}
    </div>
  );
}

function overdueTone(overdueCount: number): Tone {
  return overdueCount > 0 ? 'danger' : 'success';
}

function criticalTone(criticalCount: number): Tone {
  return criticalCount > 0 ? 'warning' : 'success';
}

function approvalTone(rate: number): Tone {
  if (rate >= 0.75) return 'success';
  if (rate >= 0.5) return 'info';
  return 'warning';
}

/**
 * Compact metrics strip rendered above the verifier queue.
 *
 * Presentational: receives already-computed metrics so it can be tested
 * independently of the Zustand store and reused on the VerifierDashboard.
 */
export const VerifierMetricsBar: React.FC<VerifierMetricsBarProps> = ({ metrics }) => {
  const t = useT();
  const { locale } = useLocale();
  const approvedPct = Math.round(metrics.approvalRate * 100);
  const criticalDescription =
    metrics.criticalCount > 0
      ? t('verifier.metricsBar.criticalDescription', { count: 3 })
      : t('verifier.metricsBar.noDeadlines');

  return (
    <section
      aria-label={t('verifier.metricsBar.region')}
      data-testid="verifier-metrics-bar"
      className="border rounded-lg shadow-sm flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x"
      style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
    >
      <MetricCell
        label={t('verifier.metricsBar.pending')}
        value={formatNumber(metrics.pendingCount, undefined, locale)}
        tone="info"
      />
      <MetricCell
        label={t('verifier.metricsBar.overdue')}
        value={formatNumber(metrics.overdueCount, undefined, locale)}
        tone={overdueTone(metrics.overdueCount)}
      />
      <MetricCell
        label={t('verifier.metricsBar.critical', { count: 3 })}
        value={formatNumber(metrics.criticalCount, undefined, locale)}
        tone={criticalTone(metrics.criticalCount)}
        description={criticalDescription}
      />
      <MetricCell
        label={t('verifier.metricsBar.rate')}
        value={formatPercent(approvedPct, 0, locale)}
        tone={approvalTone(metrics.approvalRate)}
        description={
          metrics.approvalRate === 0 && metrics.pendingCount === 0
            ? t('verifier.metricsBar.noHistory')
            : undefined
        }
      />
    </section>
  );
};
