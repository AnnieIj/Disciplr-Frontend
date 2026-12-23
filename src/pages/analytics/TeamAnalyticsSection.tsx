import { Suspense, useMemo } from 'react'
import { Users } from 'lucide-react'
import Skeleton from '../../components/Skeleton'
import { useOrgAnalytics } from '../../hooks/useOrgAnalytics'
import type { Period } from '../analyticsData'
import { formatPercentage } from '../../utils/analyticsKpis'
import { formatUsdc } from '../../utils/format'
import type { DateRangeResult } from '../analyticsValidation'
import { Card, ChartSummary, ChartTitle, SectionTitle } from './AnalyticsPrimitives'
import { AnalyticsCharts, type AnalyticsChartProps } from './chartsIsland'
import { useT } from '../../i18n'
import { formatCurrency, formatNumber, formatPercent } from '../../utils/format'

function InlineAlert({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="analytics-inline-alert">
      {message}{' '}
      <button type="button" onClick={onRetry}>Retry</button>
    </div>
  )
}

export function TeamAnalyticsSection({
  chartProps,
  orgId,
  period,
  dateRange,
  isDemo,
}: {
  chartProps: AnalyticsChartProps
  orgId?: string
  period: Period
  dateRange: DateRangeResult
  isDemo: boolean
}) {
  const t = useT()
  const orgSummary = [
    { label: t('analytics.team.totalMembers'), value: formatNumber(12) },
    { label: t('analytics.team.teamSuccessRate'), value: formatPercent(81) },
    {
      label: t('analytics.team.totalCapital'),
      value: t('analytics.vaultAnalytics.amountValue', {
        amount: formatCurrency(48200),
      }),
    },
    { label: t('analytics.team.activeVaults'), value: formatNumber(23) },
    {
      label: t('analytics.team.topPerformer'),
      value: t('analytics.team.topPerformerValue', {
        name: 'Alice',
        rate: formatPercent(94),
      }),
    },
  ]

  const {
    unavailableReason,
    analytics,
    isLoading,
    error,
    retryAnalytics,
    risk,
    isRiskLoading,
    riskError,
    retryRisk,
  } = useOrgAnalytics(orgId, period, dateRange, isDemo)

  const leaderboard = useMemo(
    () => [...(analytics?.teamPerformance ?? [])].sort((a, b) => b.successRate - a.successRate || b.vaultCount - a.vaultCount),
    [analytics],
  )
  const chartData = useMemo(
    () => leaderboard.map((member) => ({ name: member.creator, rate: member.successRate * 100 })),
    [leaderboard],
  )
  const topPerformer = leaderboard[0]

  return (
    <div className="analytics-section analytics-section--tight">
      <SectionTitle>Team &amp; Organization Analytics</SectionTitle>

          <div className="enterprise-banner-title">{t('analytics.team.bannerTitle')}</div>
          <div className="enterprise-banner-text">{t('analytics.team.bannerText')}</div>
      {unavailableReason ? (
        <Card className="analytics-team-empty">
          <div role="status">{unavailableReason}</div>
        </Card>
      ) : (
        <>
          {error && <InlineAlert message={error} onRetry={retryAnalytics} />}

          <div className="metrics-grid analytics-team-summary">
            {isLoading ? (
              Array.from({ length: 5 }, (_, index) => (
                <Card key={index}><Skeleton height={52} /></Card>
              ))
            ) : analytics ? (
              [
                { label: 'Contributing Members', value: String(analytics.teamPerformance.length) },
                { label: 'Team Success Rate', value: formatPercentage(analytics.analytics.successRate * 100) },
                { label: 'Total Capital Locked', value: `$${formatUsdc(analytics.analytics.totalCapital)} USDC` },
                { label: 'Active Vaults', value: String(analytics.analytics.activeVaults) },
                {
                  label: 'Top Performer',
                  value: topPerformer
                    ? `${topPerformer.creator} (${formatPercentage(topPerformer.successRate * 100)})`
                    : '—',
                },
              ].map((item) => (
                <Card key={item.label}>
                  <div className="analytics-team-metric-label">{item.label}</div>
                  <div className="analytics-team-metric-value">{item.value}</div>
                </Card>
              ))
            ) : !error ? (
              Array.from({ length: 5 }, (_, index) => (
                <Card key={index}><Skeleton height={52} /></Card>
              ))
            ) : null}
          </div>

          <div className="chart-grid analytics-team-details">
            <Card>
              <div className="member-head">
                <Users size={17} color="var(--muted)" />
                <ChartTitle>Member Leaderboard</ChartTitle>
              </div>
              {isLoading ? (
                <Skeleton height={160} />
              ) : error ? null : leaderboard.length === 0 ? (
                <div className="analytics-team-empty" role="status">No member performance data is available yet.</div>
              ) : (
                leaderboard.map((member) => (
                  <div key={member.creator} className="member-row">
                    <div className="member-left">
                      <div className="member-avatar">{member.creator.slice(0, 1).toUpperCase()}</div>
                      <span>{member.creator}</span>
                    </div>
                    <div className="member-right">
                      <div className="member-score an-text-success">{formatPercentage(member.successRate * 100)}</div>
                      <div className="member-vaults">
                        {member.vaultCount} vaults · ${formatUsdc(member.totalAmount)} USDC
                      </div>
                    </div>
                  </div>
                ))
              )}
            </Card>

            <Card>
              <ChartTitle>Team Success Rate</ChartTitle>
              <ChartSummary>Organization member success rates from the selected organization.</ChartSummary>
              {error ? null : (
                <Suspense fallback={<Skeleton height={160} data-testid="chart-skeleton" />}>
                  <AnalyticsCharts
                    section="team"
                    {...chartProps}
                    teamChartData={chartData}
                    isLoading={isLoading}
                  />
                </Suspense>
              )}
            </Card>

            <Card>
              <ChartTitle>Organization Risk</ChartTitle>
              {riskError ? (
                <InlineAlert message={riskError} onRetry={retryRisk} />
              ) : isRiskLoading ? (
                <Skeleton height={160} />
              ) : risk ? (
                <div className="org-summary">
                  <div className="org-row">
                    <span className="an-text-muted">Total Vaults</span>
                    <span className="org-row-value">{risk.analytics.totalVaults}</span>
                  </div>
                  <div className="org-row">
                    <span className="an-text-muted">Active Vaults</span>
                    <span className="org-row-value">{risk.analytics.activeVaults}</span>
                  </div>
                  <div className="org-row">
                    <span className="an-text-muted">Resolved Vaults</span>
                    <span className="org-row-value">{risk.analytics.resolvedVaults}</span>
                  </div>
                  <div className="org-row">
                    <span className="an-text-muted">Slash Rate</span>
                    <span className="org-row-value">{formatPercentage(risk.analytics.slashRate * 100)}</span>
                  </div>
                  <div className="org-row">
                    <span className="an-text-muted">Capital at Risk</span>
                    <span className="org-row-value">${formatUsdc(risk.analytics.capitalAtRisk)} USDC</span>
                  </div>
                </div>
              ) : (
                <div className="analytics-team-empty" role="status">No risk analytics are available.</div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
