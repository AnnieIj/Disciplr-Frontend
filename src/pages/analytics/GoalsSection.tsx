import { useMemo } from 'react'
import { BarChart2, CheckCircle, Flag, Flame } from 'lucide-react'
import type { KpiMetrics } from '../../utils/analyticsKpis'
import { formatCurrency, formatPercentage } from '../../utils/analyticsKpis'
import { safePercent, parseGoalInput } from '../analyticsValidation'
import { formatPercent, formatUsdc } from '../../utils/format'
import { useT } from '../../i18n'
import type { AnalyticsSeriesColors } from '../analyticsTheme'
import { Card, SectionTitle } from './AnalyticsPrimitives'

const RATE_GOAL_BOUNDS = { min: 0, max: 100 }
const CAPITAL_GOAL_BOUNDS = { min: 0, max: 1_000_000_000 }

export type GoalsSectionProps = {
  kpis: KpiMetrics
  seriesColors: AnalyticsSeriesColors
  goalRate: string
  goalCapital: string
  onGoalRateChange: (value: string) => void
  onGoalCapitalChange: (value: string) => void
}

export function GoalsSection({
  kpis,
  seriesColors,
  goalRate,
  goalCapital,
  onGoalRateChange,
  onGoalCapitalChange,
}: GoalsSectionProps) {
  const t = useT()
  // Invariant: goal progress is only evaluated against a finite, in-range goal.
  // Empty/invalid input shows a message and no marker — never "Goal achieved",
  // "NaN% to go" or a marker outside the bar.
  const rateGoal = useMemo(() => parseGoalInput(goalRate, RATE_GOAL_BOUNDS), [goalRate])
  const capitalGoal = useMemo(() => parseGoalInput(goalCapital, CAPITAL_GOAL_BOUNDS), [goalCapital])
  const rateGoalMet = rateGoal.value !== null && kpis.averageSuccessRate >= rateGoal.value
  const capitalGoalMet = capitalGoal.value !== null && kpis.totalCapital >= capitalGoal.value
  const rateProgress = safePercent(kpis.averageSuccessRate, 100)
  const capitalScale = Math.max(capitalGoal.value ?? 5000, kpis.totalCapital)
  const capitalProgress = safePercent(kpis.totalCapital, capitalScale)
  const capitalMarker = safePercent(capitalGoal.value ?? 5000, capitalScale)

  const quickTips = [
    { icon: <BarChart2 size={14} color={seriesColors.success} />, text: t('analytics.goals.tip.outperform') },
    { icon: <Flame size={14} color={seriesColors.warning} />, text: t('analytics.goals.tip.streak') },
    { icon: <CheckCircle size={14} color={seriesColors.success} />, text: t('analytics.goals.tip.bestMonth') },
  ]

  return (
    <div className="analytics-section analytics-section--tight">
      <SectionTitle>{t('analytics.goals.title')}</SectionTitle>
      <Card>
        <div className="goals-header">
          <Flag size={17} color="var(--accent)" />
          <span className="goals-title">{t('analytics.goals.subtitle')}</span>
        </div>
        <div className="bench-grid bench-grid--goals">
          {/* Success Rate Goal */}
          <div>
            <label className="goal-label">{t('analytics.goals.targetRateLabel')}</label>
            <input
              type="number"
              value={goalRate}
              min={0}
              max={100}
              aria-label={t('analytics.goals.targetRateAria')}
              aria-invalid={rateGoal.error ? true : undefined}
              aria-describedby="goal-rate-status"
              onChange={(e) => onGoalRateChange(e.target.value)}
            />
            <div className="goal-progress">
              <div className="goal-head">
                <span className="goal-current">
                  {t('analytics.goals.current', {
                    value: formatPercentage(kpis.averageSuccessRate),
                  })}
                </span>
                <span className={rateGoalMet ? 'an-text-success' : 'an-text-comparison'}>
                  {t('analytics.goals.goal', {
                    value:
                      rateGoal.value !== null
                        ? formatPercent(rateGoal.value)
                        : '—',
                  })}
                </span>
              </div>
              <div className="progress-track progress-track--goal">
                <div
                  className="disciplr-progress-bar progress-bar an-bg-success"
                  data-testid="goal-rate-progress"
                  role="progressbar"
                  aria-label="Success rate progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(rateProgress)}
                  style={{ width: `${rateProgress}%` }}
                />
                {rateGoal.value !== null && (
                  <div
                    data-testid="goal-rate-marker"
                    className="goal-marker an-bg-comparison"
                    style={{ left: `${safePercent(rateGoal.value, 100)}%` }}
                  />
                )}
              </div>
              <div
                id="goal-rate-status"
                className={`goal-hint ${
                  rateGoal.error
                    ? 'an-text-failed'
                    : rateGoalMet
                      ? 'an-text-success'
                      : 'an-text-muted'
                }`}
              >
                {rateGoal.error
                  ? rateGoal.error
                  : rateGoalMet
                    ? '✓ Goal achieved!'
                    : `${((rateGoal.value ?? 0) - kpis.averageSuccessRate).toFixed(1)}% to go`}
                  ? t('analytics.goals.achieved')
                  : t('analytics.goals.toGo', {
                      value: formatPercent(
                        (rateGoal.value ?? 90) - kpis.averageSuccessRate,
                        1,
                      ),
                    })}
              </div>
            </div>
          </div>

          {/* Capital Goal */}
          <div>
            <label className="goal-label">{t('analytics.goals.targetCapitalLabel')}</label>
            <input
              type="number"
              value={goalCapital}
              min={0}
              aria-label={t('analytics.goals.targetCapitalAria')}
              aria-invalid={capitalGoal.error ? true : undefined}
              aria-describedby="goal-capital-status"
              onChange={(e) => onGoalCapitalChange(e.target.value)}
            />
            <div className="goal-progress">
              <div className="goal-head">
                <span className="goal-current">
                  {t('analytics.goals.current', {
                    value: formatCurrency(kpis.totalCapital),
                  })}
                </span>
                <span className={capitalGoalMet ? 'an-text-success' : 'an-text-comparison'}>
                  {t('analytics.goals.goal', {
                    value:
                      capitalGoal.value !== null
                        ? `$${formatUsdc(capitalGoal.value)}`
                        : '—',
                  })}
                </span>
              </div>
              <div className="progress-track progress-track--goal">
                <div
                  className="disciplr-progress-bar progress-bar an-bg-success"
                  data-testid="goal-capital-progress"
                  role="progressbar"
                  aria-label="Capital goal progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(capitalProgress)}
                  style={{ width: `${capitalProgress}%` }}
                />
                {capitalGoal.value !== null && (
                  <div
                    data-testid="goal-capital-marker"
                    className="goal-marker an-bg-comparison"
                    style={{ left: `${capitalMarker}%` }}
                  />
                )}
              </div>
              <div
                id="goal-capital-status"
                className={`goal-hint ${
                  capitalGoal.error
                    ? 'an-text-failed'
                    : capitalGoalMet
                      ? 'an-text-success'
                      : 'an-text-muted'
                }`}
              >
                {capitalGoal.error
                  ? capitalGoal.error
                  : capitalGoalMet
                    ? '✓ Goal achieved!'
                    : `$${formatUsdc((capitalGoal.value ?? 0) - kpis.totalCapital)} to go`}
                  ? t('analytics.goals.achieved')
                  : t('analytics.goals.toGo', {
                      value: `$${formatUsdc(
                        (capitalGoal.value ?? 5000) - kpis.totalCapital,
                      )}`,
                    })}
              </div>
            </div>
          </div>

          {/* Score tip */}
          <div className="quick-insights">
            <div className="quick-insights-title">{t('analytics.goals.quickInsights')}</div>
            {quickTips.map((tip, i) => (
              <div key={i} className="quick-tip">
                {tip.icon} {tip.text}
              </div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  )
}
