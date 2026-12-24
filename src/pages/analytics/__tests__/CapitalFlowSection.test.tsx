import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { ANALYTICS_TOKEN_FALLBACKS, buildAnalyticsSeriesColors } from '../../analyticsTheme'
import { CapitalFlowSection } from '../CapitalFlowSection'

const flow = {
  releasedAmount: '1.1234568',
  redirectedAmount: '2.5',
  releasedDestinations: 1,
  redirectedDestinations: 2,
  feeAmount: '0',
  hasFeeData: false,
  releasedShare: 30,
  redirectedShare: 70,
}

const renderSection = () => render(
  <MemoryRouter>
    <CapitalFlowSection
      flow={flow}
      seriesColors={buildAnalyticsSeriesColors(ANALYTICS_TOKEN_FALLBACKS)}
      isLoading={false}
      hasError={false}
    />
  </MemoryRouter>,
)

describe('CapitalFlowSection', () => {
  it('renders computed totals and links each flow card to filtered transactions', () => {
    renderSection()

    expect(screen.getByText('$1.1234568 USDC')).toBeInTheDocument()
    expect(screen.getByText('$2.50 USDC')).toBeInTheDocument()
    expect(screen.queryByText('Fee Summary')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Released to Success/ })).toHaveAttribute('href', '/transactions?type=release')
    expect(screen.getByRole('link', { name: /Redirected on Failure/ })).toHaveAttribute('href', '/transactions?type=redirect')
  })

  it('shows loading and unavailable states without rendering totals', () => {
    const { rerender } = renderSection()
    rerender(
      <MemoryRouter>
        <CapitalFlowSection
          flow={flow}
          seriesColors={buildAnalyticsSeriesColors(ANALYTICS_TOKEN_FALLBACKS)}
          isLoading
          hasError={false}
        />
      </MemoryRouter>,
    )
    expect(screen.getByLabelText('Loading capital flow')).toBeInTheDocument()
    expect(screen.queryByText('$1.1234568 USDC')).not.toBeInTheDocument()

    rerender(
      <MemoryRouter>
        <CapitalFlowSection
          flow={flow}
          seriesColors={buildAnalyticsSeriesColors(ANALYTICS_TOKEN_FALLBACKS)}
          isLoading={false}
          hasError
        />
      </MemoryRouter>,
    )
    expect(screen.getByText('Capital flow data is unavailable.')).toBeInTheDocument()
  })
})
