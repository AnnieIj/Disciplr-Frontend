import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { KpiGrid } from '../KpiGrid';
import { LocaleProvider, en } from '../../../i18n';
import { es } from '../../../i18n/es';
import type { KpiMetrics } from '../../../utils/analyticsKpis';
import { formatCurrency, formatPercentage } from '../../../utils/analyticsKpis';
import {
  ANALYTICS_TOKEN_FALLBACKS,
  buildAnalyticsSeriesColors,
} from '../../analyticsTheme';

const seriesColors = buildAnalyticsSeriesColors(ANALYTICS_TOKEN_FALLBACKS);

const createKpiMetrics = (overrides: Partial<KpiMetrics> = {}): KpiMetrics => ({
  totalCapital: 12000,
  prevTotalCapital: 10800,
  averageSuccessRate: 75,
  prevAverageSuccessRate: 70,
  totalMilestones: 42,
  prevTotalMilestones: 39,
  capitalDelta: 1200,
  successDelta: 5,
  milestoneDelta: 3,
  capitalTrend: true,
  successTrend: true,
  milestoneTrend: true,
  ...overrides,
});

describe('KpiGrid', () => {
  it('formats a positive capital delta', () => {
    render(<KpiGrid kpis={createKpiMetrics({ capitalDelta: 1200 })} seriesColors={seriesColors} />);

    expect(screen.getByText(/^\+.*1,200.* vs prev$/)).toBeInTheDocument();
  });

  it('formats a negative capital delta', () => {
    render(<KpiGrid kpis={createKpiMetrics({ capitalDelta: -1200, capitalTrend: false })} seriesColors={seriesColors} />);

    expect(screen.getByText(/^-.*1,200.* vs prev$/)).toBeInTheDocument();
  });

  it('shows neutral caption for zero delta', () => {
    render(
      <KpiGrid
        kpis={createKpiMetrics({
          capitalDelta: 0,
          successDelta: 0,
          milestoneDelta: 0,
        })}
        seriesColors={seriesColors}
      />,
    );

    expect(screen.getByText(en['analytics.kpi.usdc'])).toBeInTheDocument();
    expect(screen.getByText(en['analytics.kpi.average'])).toBeInTheDocument();
    expect(screen.getByText(en['analytics.kpi.allTime'])).toBeInTheDocument();
  });

  it('renders formatCurrency and formatPercentage output for NaN deltas', () => {
    render(
      <KpiGrid
        kpis={createKpiMetrics({
          capitalDelta: Number.NaN,
          successDelta: Number.NaN,
        })}
        seriesColors={seriesColors}
      />,
    );

    expect(
      screen.getByText(formatCurrency(Number.NaN)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(formatPercentage(Number.NaN)),
    ).toBeInTheDocument();
  });

  it('hides trend icons from AT', () => {
    const { container } = render(
      <KpiGrid
        kpis={createKpiMetrics({ capitalDelta: 1200, successDelta: -5, successTrend: false })}
        seriesColors={seriesColors}
      />,
    );

    const icons = container.querySelectorAll('svg');
    expect(icons.length).toBeGreaterThan(0);
    icons.forEach((icon) => {
      expect(icon).toHaveAttribute('aria-hidden', 'true');
    });
  });

  it('renders Spanish tile titles under the es locale', () => {
    render(
      <LocaleProvider initialLocale="es" catalogs={{ es }}>
        <KpiGrid kpis={createKpiMetrics()} seriesColors={seriesColors} />
      </LocaleProvider>,
    );

    expect(screen.getByText(es['analytics.kpi.totalCapital'] as string)).toBeInTheDocument();
    expect(screen.getByText(es['analytics.kpi.successRate'] as string)).toBeInTheDocument();
    expect(screen.getByText(es['analytics.kpi.totalMilestones'] as string)).toBeInTheDocument();
    expect(screen.getByText(es['analytics.kpi.title'] as string)).toBeInTheDocument();
  });
});
