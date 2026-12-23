import { ArrowDownRight, ArrowUpRight, DollarSign } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Skeleton } from '../../components/Skeleton'
import { formatPercentage } from '../../utils/analyticsKpis'
import { formatUsdc } from '../../utils/format'
import type { CapitalFlowMetrics } from '../../utils/analyticsKpis'
import type { AnalyticsSeriesColors } from '../analyticsTheme'
import { useT } from '../../i18n'
import { formatCurrency, formatNumber, formatPercent } from '../../utils/format'
import { Card, SectionTitle } from './AnalyticsPrimitives'

  const t = useT()
  const amountValue = (amount: number) =>
    t('analytics.vaultAnalytics.amountValue', { amount: formatCurrency(amount) })

interface CapitalFlowSectionProps {
  flow: CapitalFlowMetrics
  seriesColors: AnalyticsSeriesColors
  isLoading: boolean
  hasError: boolean
}

export function CapitalFlowSection({ flow, seriesColors, isLoading, hasError }: CapitalFlowSectionProps) {
  return (
    <div className="analytics-section">
      <SectionTitle>{t('analytics.capitalFlow.title')}</SectionTitle>
      {isLoading ? (
        <div className="flow-grid" aria-label="Loading capital flow">
          <Skeleton height={120} />
          <Skeleton height={120} />
          <Skeleton height={120} />
        </div>
      ) : hasError ? (
        <p role="status">Capital flow data is unavailable.</p>
      ) : (
        <div className="flow-grid">
          <Card>
            <Link to="/transactions?type=release" className="flow-link">
              <div className="flow-head">
                <ArrowUpRight size={17} color={seriesColors.success} />
                <span className="flow-label">Released to Success</span>
              </div>
              <div className="flow-value an-text-success">${formatUsdc(flow.releasedAmount)} USDC</div>
              <div className="flow-caption">
                Paid out to {flow.releasedDestinations} success {flow.releasedDestinations === 1 ? 'address' : 'addresses'}
                {' · '}{formatPercentage(flow.releasedShare, 2)} of flow
              </div>
            </Link>
          </Card>

          <Card>
            <Link to="/transactions?type=redirect" className="flow-link">
              <div className="flow-head">
                <ArrowDownRight size={17} color={seriesColors.failed} />
                <span className="flow-label">Redirected on Failure</span>
              </div>
              <div className="flow-value an-text-failed">${formatUsdc(flow.redirectedAmount)} USDC</div>
              <div className="flow-caption">
                Sent to {flow.redirectedDestinations} failure {flow.redirectedDestinations === 1 ? 'destination' : 'destinations'}
                {' · '}{formatPercentage(flow.redirectedShare, 2)} of flow
              </div>
            </Link>
          </Card>

          {flow.hasFeeData && (
            <Card>
              <Link to="/transactions" className="flow-link">
                <div className="flow-head">
                  <DollarSign size={17} color="var(--muted)" />
                  <span className="flow-label">Fee Summary</span>
                </div>
                <div className="flow-value">${formatUsdc(flow.feeAmount)} USDC</div>
                <div className="flow-caption">Total fees from confirmed activity</div>
              </Link>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
