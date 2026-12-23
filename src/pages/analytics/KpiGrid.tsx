import { ArrowDownRight, ArrowUpRight, Award, CheckCircle, Target } from 'lucide-react'
import type { KpiMetrics } from '../../utils/analyticsKpis'
import { formatCurrency, formatPercentage } from '../../utils/analyticsKpis'
import type { AnalyticsSeriesColors } from '../analyticsTheme'
import { useT } from '../../i18n'
import { Card, SectionTitle } from './AnalyticsPrimitives'

export function KpiGrid({
  kpis,
  seriesColors,
}: {
  kpis: KpiMetrics
  seriesColors: AnalyticsSeriesColors
}) {
  const t = useT()
  const deltaCaption = (
    delta: number,
    formatted: string,
    neutral: string,
  ): string => {
    if (Number.isNaN(delta)) return formatted
    if (delta === 0) return neutral
    return t('analytics.kpi.vsPrev', {
      value: `${delta > 0 ? '+' : ''}${formatted}`,
    })
  }

  const stats = [
    {
      label: t('analytics.kpi.totalCapital'),
      value: formatCurrency(kpis.totalCapital),
      sub: deltaCaption(
        kpis.capitalDelta,
        formatCurrency(kpis.capitalDelta),
        t('analytics.kpi.usdc'),
      ),
      icon: <Target size={17} color={seriesColors.success} />,
      up: kpis.capitalTrend,
    },
    {
      label: t('analytics.kpi.successRate'),
      value: formatPercentage(kpis.averageSuccessRate),
      sub: deltaCaption(
        kpis.successDelta,
        formatPercentage(kpis.successDelta, 1),
        t('analytics.kpi.average'),
      ),
      icon: <CheckCircle size={17} color={seriesColors.success} />,
      up: kpis.successTrend,
    },
    {
      label: t('analytics.kpi.totalMilestones'),
      value: `${kpis.totalMilestones}`,
      sub: deltaCaption(
        kpis.milestoneDelta,
        `${kpis.milestoneDelta}`,
        t('analytics.kpi.allTime'),
      ),
      icon: <Award size={17} color={seriesColors.success} />,
      up: kpis.milestoneTrend,
    },
  ]

  return (
    <div className="analytics-section">
      <SectionTitle>{t('analytics.kpi.title')}</SectionTitle>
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
