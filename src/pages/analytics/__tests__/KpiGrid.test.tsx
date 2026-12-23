import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import KpiGrid from '../KpiGrid';
import type { KpiMetrics } from '../../../utils/analyticsKpis';
import { formatCurrency, formatPercentage } from '../../../utils/format';

const createKpiMetrics = (overrides: Partial<KpiMetrics> = {}): KpiMetrics => ({
  totalCapital: 12000,
  capitalDelta: 1200,
  successRate: 0.75,
  successDelta: 0.05,
  totalTransactions: 42,
  transactionsDelta: 3,
  averageTransaction: 250,
  averageDelta: 10,
  ...overrides,
});

describe('KpiGrid', () => {
  it('formats a positive capital delta', () => {
    render(<KpiGrid metrics={createKpiMetrics({ capitalDelta: 1200 })} />);

    expect(screen.getByText(/^\+\$1,200 vs prev$/)).toBeInTheDocument();
  });

  it('formats a negative capital delta', () => {
    render(<KpiGrid metrics={createKpiMetrics({ capitalDelta: -1200 })} />);

    expect(screen.getByText(/^-\$1,200 vs prev$/)).toBeInTheDocument();
  });

  it('shows neutral caption for zero delta', () => {
    render(
      <KpiGrid
        metrics={createKpiMetrics({
          capitalDelta: 0,
          successDelta: 0,
          transactionsDelta: 0,
          averageDelta: 0,
        })}
      />,
    );

    expect(screen.getByText('USDC')).toBeInTheDocument();
    expect(screen.getByText('Average')).toBeInTheDocument();
    expect(screen.getByText('All time')).toBeInTheDocument();
  });

  it('renders formatCurrency and formatPercentage output for NaN deltas', () => {
    render(
      <KpiGrid
        metrics={createKpiMetrics({
          capitalDelta: Number.NaN,
          successDelta: Number.NaN,
        })}
      />,
    );

    expect(
      screen.getByText(`${formatCurrency(Number.NaN)} vs prev`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`${formatPercentage(Number.NaN)} vs prev`),
    ).toBeInTheDocument();
  });

  it('hides trend icons from AT', () => {
    const { container } = render(
      <KpiGrid
        metrics={createKpiMetrics({ capitalDelta: 1200, successDelta: -0.05 })}
      />,
    );

    const icons = container.querySelectorAll('svg');
    expect(icons.length).toBeGreaterThan(0);
    icons.forEach((icon) => {
      expect(icon).toHaveAttribute('aria-hidden', 'true');
    });
  });

  it('conveys trend direction in text', () => {
    render(
      <KpiGrid
        metrics={createKpiMetrics({ capitalDelta: 1200, successDelta: -0.05 })}
      />,
    );

    expect(screen.getByText(/up/i)).toBeInTheDocument();
    expect(screen.getByText(/down/i)).toBeInTheDocument();
  });
});