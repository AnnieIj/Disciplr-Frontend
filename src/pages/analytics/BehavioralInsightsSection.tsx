import { useMemo } from 'react'
import { AlertTriangle, Award, Flame, TrendingUp } from 'lucide-react'
import type { AnalyticsSeriesColors } from '../analyticsTheme'
import { useT } from '../../i18n'
import { formatPercent } from '../../utils/format'
import { Card, SectionTitle } from './AnalyticsPrimitives'

export function BehavioralInsightsSection({
  chartData,
  seriesColors,
}: {
  chartData: { name: string; success: number }[]
  seriesColors: AnalyticsSeriesColors
}) {
  const t = useT()
  const bestPeriod = useMemo(() => {
    if (!chartData.length) return null
    return chartData.reduce((best, current) => (current.success > best.success ? current : best))
  }, [chartData])

  const currentStreak = useMemo(() => {
    let streak = 0
    for (let i = chartData.length - 1; i >= 0; i--) {
      if (chartData[i].success >= 80) {
        streak++
      } else {
        break
      }
    }
    return streak
  }, [chartData])

  return (
    <div className="analytics-section">
      <SectionTitle>{t('analytics.behavioral.title')}</SectionTitle>
      <div className="insights-grid">
        <Card className="analytics-card--center">
          <Flame size={26} color={seriesColors.warning} className="insight-icon" />
          <div className="insight-value insight-value--lg an-text-warning">{currentStreak}</div>
          <div className="insight-title">{t('analytics.behavioral.currentStreak')}</div>
          <div className="insight-caption">{t('analytics.behavioral.currentStreakCaption')}</div>
        </Card>

        <Card className="analytics-card--center">
          <TrendingUp size={26} color={seriesColors.success} className="insight-icon" />
          <div className="insight-value insight-value--md an-text-success">
            {bestPeriod?.name ?? '—'}
          </div>
          <div className="insight-title">{t('analytics.behavioral.bestPeriod')}</div>
          <div className="insight-caption">
            {bestPeriod
              ? t('analytics.behavioral.bestPeriodRate', {
                  rate: formatPercent(bestPeriod.success),
                })
              : t('analytics.behavioral.noData')}
          </div>
        </Card>

        <Card className="analytics-card--center">
          <AlertTriangle size={26} color={seriesColors.failed} className="insight-icon" />
          <div className="insight-value insight-value--md an-text-failed">
            {t('analytics.behavioral.quarterQ1')}
          </div>
          <div className="insight-title">{t('analytics.behavioral.needsWork')}</div>
          <div className="insight-caption">{t('analytics.behavioral.needsWorkCaption')}</div>
        </Card>

        <Card className="analytics-card--center">
          <Award size={26} color={seriesColors.success} className="insight-icon" />
          <div className="insight-value insight-value--lg an-text-success">82</div>
          <div className="insight-title">{t('analytics.behavioral.score')}</div>
          <div className="insight-caption">{t('analytics.behavioral.scoreCaption')}</div>
        </Card>
      </div>
    </div>
  )
}
