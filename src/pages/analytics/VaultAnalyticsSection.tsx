import { Suspense } from 'react'
import { Clock, DollarSign } from 'lucide-react'
import Skeleton from '../../components/Skeleton'
import { milestoneTypes } from '../analyticsData'
import { Card, ChartSummary, ChartTitle, SectionTitle } from './AnalyticsPrimitives'
import { AnalyticsCharts, type AnalyticsChartProps } from './chartsIsland'
import { useT, type MessageKey } from '../../i18n'
import { formatCurrency, formatNumber } from '../../utils/format'

const MILESTONE_TYPE_KEYS: Record<string, MessageKey> = {
  dailyExercise: 'analytics.vaultAnalytics.milestoneTypes.dailyExercise',
  studyGoal: 'analytics.vaultAnalytics.milestoneTypes.studyGoal',
  noSpending: 'analytics.vaultAnalytics.milestoneTypes.noSpending',
  reading: 'analytics.vaultAnalytics.milestoneTypes.reading',
  sleepSchedule: 'analytics.vaultAnalytics.milestoneTypes.sleepSchedule',
}

export function VaultAnalyticsSection({
  chartProps,
}: {
  chartProps: AnalyticsChartProps
}) {
  const t = useT()
  const vaultStats = [
    {
      icon: <Clock size={15} color="var(--muted)" />,
      label: t('analytics.vaultAnalytics.avgDuration'),
      value: t('analytics.vaultAnalytics.daysValue', { count: formatNumber(18) }),
    },
    {
      icon: <DollarSign size={15} color="var(--muted)" />,
      label: t('analytics.vaultAnalytics.avgAmount'),
      value: t('analytics.vaultAnalytics.amountValue', { amount: formatCurrency(592) }),
    },
  ]

  return (
    <div className="analytics-section">
      <SectionTitle>{t('analytics.vaultAnalytics.title')}</SectionTitle>
      <div className="chart-grid">
        {/* Donut */}
        <Card>
          <ChartTitle>{t('analytics.vaultAnalytics.byStatus')}</ChartTitle>
          <ChartSummary>
            {t('analytics.vaultAnalytics.byStatusSummary')}
          </ChartSummary>
          <Suspense fallback={<Skeleton height={180} data-testid="chart-skeleton" />}>
            <AnalyticsCharts section="donut" {...chartProps} />
          </Suspense>
        </Card>

        {/* Vault Stats */}
        <Card>
          <ChartTitle>{t('analytics.vaultAnalytics.statsTitle')}</ChartTitle>
          <div className="vault-stats-list">
            {vaultStats.map((item, i) => (
              <div key={i} className="vault-stat-row">
                <div className="vault-stat-label">
                  {item.icon} {item.label}
                </div>
                <div className="vault-stat-value">{item.value}</div>
              </div>
            ))}
          </div>

          <div className="milestone-heading">
            {t('analytics.vaultAnalytics.commonMilestones')}
          </div>
          {milestoneTypes.map((m, i) => (
            <div key={i} className="milestone-item">
              <div className="milestone-row">
                <span>{t(MILESTONE_TYPE_KEYS[m.id])}</span>
                <span className="an-text-muted">{formatNumber(m.count)}</span>
              </div>
              <div className="progress-track--thin">
                <div
                  className="disciplr-progress-bar progress-bar progress-bar--animated an-bg-milestone"
                  style={{ width: `${(m.count / 12) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </Card>
      </div>
    </div>
  )
}
