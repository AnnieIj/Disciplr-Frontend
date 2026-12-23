import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useOrgAnalytics } from '../../../hooks/useOrgAnalytics'
import { ANALYTICS_TOKEN_FALLBACKS, buildAnalyticsSeriesColors } from '../../analyticsTheme'
import { TeamAnalyticsSection } from '../TeamAnalyticsSection'
import type { AnalyticsChartProps } from '../chartsIsland'

vi.mock('../../../hooks/useOrgAnalytics', () => ({ useOrgAnalytics: vi.fn() }))
vi.mock('../chartsIsland', () => ({
  AnalyticsCharts: ({ teamChartData = [] }: { teamChartData?: { name: string; rate: number }[] }) => (
    <div data-testid="team-chart">Chart: {teamChartData.map((item) => item.name).join(', ')}</div>
  ),
}))

const mockUseOrgAnalytics = vi.mocked(useOrgAnalytics)
const retryAnalytics = vi.fn()
const retryRisk = vi.fn()
const colors = buildAnalyticsSeriesColors(ANALYTICS_TOKEN_FALLBACKS)

const chartProps: AnalyticsChartProps = {
  displayData: [],
  chartData: [],
  period: '30d',
  vaultStatusData: [],
  showComparison: false,
  chartAnimationEnabled: false,
  tooltipStyle: {},
  seriesColors: colors,
  chartTokens: ANALYTICS_TOKEN_FALLBACKS,
  successLegendEntries: [],
  capitalLegendEntries: [],
  isLoading: false,
}

function state(overrides: Partial<ReturnType<typeof useOrgAnalytics>> = {}): ReturnType<typeof useOrgAnalytics> {
  return {
    unavailableReason: null,
    analytics: null,
    isLoading: false,
    error: null,
    retryAnalytics,
    risk: null,
    isRiskLoading: false,
    riskError: null,
    retryRisk,
    ...overrides,
  }
}

function renderSection() {
  return render(
    <TeamAnalyticsSection
      chartProps={chartProps}
      orgId="org-1"
      period="30d"
      dateRange={{ status: 'empty' }}
      isDemo={false}
    />,
  )
}

describe('TeamAnalyticsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows an explanatory empty state when an organization is not selected', () => {
    mockUseOrgAnalytics.mockReturnValue(state({
      unavailableReason: 'Select an organization to view team analytics.',
    }))

    renderSection()

    expect(screen.getByRole('status')).toHaveTextContent(/select an organization/i)
    expect(screen.queryByText('Alice')).not.toBeInTheDocument()
  })

  it('renders organization totals and member data from the API state', () => {
    mockUseOrgAnalytics.mockReturnValue(state({
      analytics: {
        orgId: 'org-1',
        analytics: {
          totalCapital: '1200.5',
          successRate: 0.75,
          activeVaults: 1,
          completedVaults: 3,
          failedVaults: 1,
        },
        teamPerformance: [
          { creator: 'GCREATOR', vaultCount: 2, totalAmount: '500', successRate: 0.5 },
        ],
        generatedAt: '2026-12-23T00:00:00.000Z',
      },
      risk: {
        orgId: 'org-1',
        generatedAt: '2026-12-23T00:00:00.000Z',
        range: { startDate: '2026-11-23T00:00:00.000Z', endDate: '2026-12-23T00:00:00.000Z' },
        analytics: {
          totalVaults: 5,
          activeVaults: 1,
          resolvedVaults: 4,
          slashedVaults: 1,
          slashRate: 0.25,
          capitalAtRisk: '200',
        },
      },
    }))

    renderSection()

    expect(screen.getByText('GCREATOR')).toBeInTheDocument()
    expect(screen.getByText('$1,200.50 USDC')).toBeInTheDocument()
    expect(screen.getByTestId('team-chart')).toHaveTextContent('GCREATOR')
    expect(screen.getByText('25%')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps the leaderboard visible and scopes risk retry to the risk panel', () => {
    mockUseOrgAnalytics.mockReturnValue(state({
      analytics: {
        orgId: 'org-1',
        analytics: {
          totalCapital: '100',
          successRate: 1,
          activeVaults: 0,
          completedVaults: 1,
          failedVaults: 0,
        },
        teamPerformance: [
          { creator: 'GCREATOR', vaultCount: 1, totalAmount: '100', successRate: 1 },
        ],
        generatedAt: '2026-12-23T00:00:00.000Z',
      },
      riskError: 'Organization risk analytics could not be loaded.',
    }))

    renderSection()

    expect(screen.getByText('GCREATOR')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(/risk analytics could not be loaded/i)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(retryRisk).toHaveBeenCalledOnce()
    expect(retryAnalytics).not.toHaveBeenCalled()
  })
})
