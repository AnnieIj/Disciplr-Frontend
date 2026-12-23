import { ArrowDownRight, ArrowUpRight, Award, CheckCircle, Target } from 'lucide-react'
import type { KpiMetrics } from '../../utils/analyticsKpis'
import { formatCurrency, formatPercentage } from '../../utils/analyticsKpis'
import type { AnalyticsSeriesColors } from '../analyticsTheme'
import { Card, SectionTitle } from './AnalyticsPrimitives'

export function KpiGrid({
  kpis,
  seriesColors,
}: {
  kpis: KpiMetrics
  seriesColors: AnalyticsSeriesColors
}) {
  const deltaCaption = (
    delta: number,
    formatted: string,
    neutral: string,
  ): string => {
    if (Number.isNaN(delta)) return formatted
    if (delta === 0) return neutral
    return `${delta > 0 ? '+' : ''}${formatted} vs prev`
  }

  const stats = [
    {
      label: 'Total Capital Locked',
      value: formatCurrency(kpis.totalCapital),
      sub: deltaCaption(
        kpis.capitalDelta,
        formatCurrency(kpis.capitalDelta),
        'USDC',
      ),
      icon: <Target size={17} color={seriesColors.success} />,
      up: kpis.capitalTrend,
    },
    {
      label: 'Success Rate',
      value: formatPercentage(kpis.averageSuccessRate),
      sub: deltaCaption(
        kpis.successDelta,
        formatPercentage(kpis.successDelta, 1),
        'Average',
      ),
      icon: <CheckCircle size={17} color={seriesColors.success} />,
      up: kpis.successTrend,
    },
    {
      label: 'Total Milestones',
      value: `${kpis.totalMilestones}`,
      sub: deltaCaption(
        kpis.milestoneDelta,
        `${kpis.milestoneDelta}`,
        'All time',
      ),
      icon: <Award size={17} color={seriesColors.success} />,
      up: kpis.milestoneTrend,
    },
  ]

  return (
    <div className="analytics-section">
      <SectionTitle>Key Metrics</SectionTitle>
      <div className="metrics-grid">
        {stats.map((stat, i) => (
          <Card key={i}>
            <div className="kpi-head">
              <span className="kpi-label">{stat.label}</span>
              {stat.icon}
            </div>
            <div className="kpi-value">{stat.value}</div>
            <div className={`kpi-delta ${stat.up ? 'an-text-success' : 'an-text-failed'}`}>
              {stat.up ? (
                <ArrowUpRight size={11} aria-hidden="true" focusable="false" />
              ) : (
                <ArrowDownRight size={11} aria-hidden="true" focusable="false" />
              )}
              {stat.sub}
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
