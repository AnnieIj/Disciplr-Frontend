import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GoalsSection } from '../GoalsSection';
import type { KpiMetrics } from '../../../utils/analyticsKpis';
import { formatPercentage } from '../../../utils/analyticsKpis';
import { formatUsdc } from '../../../utils/format';
import {
  ANALYTICS_TOKEN_FALLBACKS,
  buildAnalyticsSeriesColors,
} from '../../analyticsTheme';

const seriesColors = buildAnalyticsSeriesColors(ANALYTICS_TOKEN_FALLBACKS);

const createKpiMetrics = (overrides: Partial<KpiMetrics> = {}): KpiMetrics => ({
  totalCapital: 12000,
  prevTotalCapital: 10000,
  averageSuccessRate: 75,
  prevAverageSuccessRate: 70,
  totalMilestones: 12,
  prevTotalMilestones: 10,
  capitalDelta: 2000,
  successDelta: 5,
  milestoneDelta: 2,
  capitalTrend: true,
  successTrend: true,
  milestoneTrend: true,
  ...overrides,
});

type RenderOptions = {
  kpis?: Partial<KpiMetrics>;
  goalRate?: string;
  goalCapital?: string;
  onGoalRateChange?: (value: string) => void;
  onGoalCapitalChange?: (value: string) => void;
};

function renderGoals(options: RenderOptions = {}) {
  const onGoalRateChange = options.onGoalRateChange ?? vi.fn();
  const onGoalCapitalChange = options.onGoalCapitalChange ?? vi.fn();

  render(
    <GoalsSection
      kpis={createKpiMetrics(options.kpis)}
      seriesColors={seriesColors}
      goalRate={options.goalRate ?? '90'}
      goalCapital={options.goalCapital ?? '5000'}
      onGoalRateChange={onGoalRateChange}
      onGoalCapitalChange={onGoalCapitalChange}
    />,
  );

  return { onGoalRateChange, onGoalCapitalChange };
}

function getProgressValue(element: HTMLElement): number {
  const value = Number(element.getAttribute('aria-valuenow'));
  expect(Number.isFinite(value)).toBe(true);
  expect(value).toBeGreaterThanOrEqual(0);
  expect(value).toBeLessThanOrEqual(100);
  return value;
}

describe('GoalsSection', () => {
  it('renders current values and valid goals', () => {
    renderGoals({ goalRate: '80', goalCapital: '15000' });

    expect(
      screen.getByText(`Current: ${formatPercentage(75)}`),
    ).toBeInTheDocument();
    expect(screen.getByText('Goal: 80%')).toBeInTheDocument();
    expect(screen.getByText('Current: $12,000')).toBeInTheDocument();
    expect(
      screen.getByText(`Goal: $${formatUsdc(15000)}`),
    ).toBeInTheDocument();
    expect(screen.getByText('5.0% to go')).toBeInTheDocument();
    expect(
      screen.getByText(`$${formatUsdc(3000)} to go`),
    ).toBeInTheDocument();
  });

  it.each(['abc', '150'])(
    'rejects an out-of-range rate goal (%s)',
    (invalidRate) => {
      renderGoals({ goalRate: invalidRate, kpis: { averageSuccessRate: 95 } });

      expect(
        screen.getByText('Enter a value between 0 and 100.'),
      ).toBeInTheDocument();
      expect(screen.getByText('Goal: —')).toBeInTheDocument();
      expect(
        document.getElementById('goal-rate-status'),
      ).not.toHaveTextContent('✓ Goal achieved!');
      expect(document.getElementById('goal-rate-status')).toHaveTextContent(
        'Enter a value between 0 and 100.',
      );
      expect(screen.getByLabelText('Target success rate')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      expect(screen.queryByTestId('goal-rate-marker')).not.toBeInTheDocument();
    },
  );

  it('rejects a negative or out-of-range capital goal', () => {
    renderGoals({ goalCapital: '-5' });

    expect(
      screen.getByText('Enter a value between 0 and 1000000000.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Goal: —')).toBeInTheDocument();
    expect(screen.queryByTestId('goal-capital-marker')).not.toBeInTheDocument();
  });

  it('handles a zero capital goal without NaN or Infinity', () => {
    renderGoals({
      goalCapital: '0',
      kpis: { totalCapital: 0, averageSuccessRate: 0 },
    });

    const bar = screen.getByTestId('goal-capital-progress');
    expect(bar.style.width).not.toMatch(/NaN|Infinity/);
    expect(
      screen.getByText(`Goal: $${formatUsdc(0)}`),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
    expect(getProgressValue(bar)).toBe(0);

    const rateBar = screen.getByTestId('goal-rate-progress');
    expect(rateBar.style.width).not.toMatch(/NaN|Infinity/);
    expect(getProgressValue(rateBar)).toBe(0);
  });

  it('handles a zero capital goal with locked capital', () => {
    renderGoals({
      goalCapital: '0',
      kpis: { totalCapital: 12000, averageSuccessRate: 75 },
    });

    const bar = screen.getByTestId('goal-capital-progress');
    expect(bar.style.width).toBe('100%');
    expect(getProgressValue(bar)).toBe(100);
    expect(
      document.getElementById('goal-capital-status'),
    ).toHaveTextContent('✓ Goal achieved!');
    expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
  });

  it('caps progress at 100 when the capital goal is exceeded', () => {
    renderGoals({
      goalCapital: '5000',
      kpis: { totalCapital: 20000 },
    });

    const bar = screen.getByTestId('goal-capital-progress');
    expect(bar.style.width).toBe('100%');
    expect(getProgressValue(bar)).toBe(100);
    expect(
      document.getElementById('goal-capital-status'),
    ).toHaveTextContent('✓ Goal achieved!');

    const marker = screen.getByTestId('goal-capital-marker');
    expect(marker.style.left).not.toMatch(/NaN|Infinity/);
    expect(Number.parseFloat(marker.style.left)).toBeLessThanOrEqual(100);
  });

  it('shows an achieved state when the rate goal is exceeded and caps the bar', () => {
    renderGoals({
      goalRate: '50',
      kpis: { averageSuccessRate: 120 },
    });

    const bar = screen.getByTestId('goal-rate-progress');
    expect(bar.style.width).toBe('100%');
    expect(getProgressValue(bar)).toBe(100);
    expect(
      document.getElementById('goal-rate-status'),
    ).toHaveTextContent('✓ Goal achieved!');
    expect(
      screen.getByText(`Current: ${formatPercentage(120)}`),
    ).toBeInTheDocument();
  });

  it('exposes aria-valuenow within 0-100 on both progress bars', () => {
    renderGoals({
      goalRate: '80',
      goalCapital: '5000',
      kpis: { averageSuccessRate: 75, totalCapital: 2500 },
    });

    const rateBar = screen.getByTestId('goal-rate-progress');
    const capitalBar = screen.getByTestId('goal-capital-progress');
    expect(rateBar).toHaveAttribute('role', 'progressbar');
    expect(capitalBar).toHaveAttribute('role', 'progressbar');
    expect(getProgressValue(rateBar)).toBe(75);
    expect(getProgressValue(capitalBar)).toBe(50);
  });

  it('passes raw input to handlers without clamping or parsing', () => {
    const { onGoalRateChange, onGoalCapitalChange } = renderGoals({
      goalRate: '90',
      goalCapital: '5000',
    });

    fireEvent.change(screen.getByLabelText('Target success rate'), {
      target: { value: '150' },
    });
    fireEvent.change(screen.getByLabelText('Target capital locked'), {
      target: { value: '2500.5' },
    });

    expect(onGoalRateChange).toHaveBeenCalledWith('150');
    expect(onGoalCapitalChange).toHaveBeenCalledWith('2500.5');
  });

  it('renders the validation hint when the rate input is empty', () => {
    renderGoals({ goalRate: '' });

    expect(screen.getByText('Enter a target value.')).toBeInTheDocument();
    expect(screen.getByText('Goal: —')).toBeInTheDocument();
  });
});
