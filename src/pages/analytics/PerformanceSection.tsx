import { Suspense } from 'react'
import Skeleton from '../../components/Skeleton'
import { SectionTitle } from './AnalyticsPrimitives'
import { AnalyticsCharts, type AnalyticsChartProps } from './chartsIsland'
import { useT } from '../../i18n'

export function PerformanceSection({
  chartProps,
  showComparison,
}: {
  chartProps: AnalyticsChartProps
  showComparison: boolean
}) {
  const t = useT()
  return (
    <div className="analytics-section">
      <SectionTitle>
        {t('analytics.performance.title')}{' '}
        {showComparison && (
          <span className="analytics-comparison-note">
            {t('analytics.performance.comparing')}
          </span>
        )}
      </SectionTitle>
      <Suspense fallback={<Skeleton height={300} data-testid="chart-skeleton" />}>
        <AnalyticsCharts section="performance" {...chartProps} />
      </Suspense>
    </div>
  )
}
