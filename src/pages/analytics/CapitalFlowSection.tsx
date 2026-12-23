import { ArrowDownRight, ArrowUpRight, DollarSign } from 'lucide-react'
import type { AnalyticsSeriesColors } from '../analyticsTheme'
import { useT } from '../../i18n'
import { formatCurrency, formatNumber, formatPercent } from '../../utils/format'
import { Card, SectionTitle } from './AnalyticsPrimitives'

export function CapitalFlowSection({ seriesColors }: { seriesColors: AnalyticsSeriesColors }) {
  const t = useT()
  const amountValue = (amount: number) =>
    t('analytics.vaultAnalytics.amountValue', { amount: formatCurrency(amount) })

  return (
    <div className="analytics-section">
      <SectionTitle>{t('analytics.capitalFlow.title')}</SectionTitle>
      <div className="flow-grid">
        <Card>
          <div className="flow-head">
            <ArrowUpRight size={17} color={seriesColors.success} />
            <span className="flow-label">{t('analytics.capitalFlow.released')}</span>
          </div>
          <div className="flow-value an-text-success">{amountValue(8750)}</div>
          <div className="flow-caption">
            {t('analytics.capitalFlow.releasedCaption', { count: formatNumber(14) })}
          </div>
        </Card>

        <Card>
          <div className="flow-head">
            <ArrowDownRight size={17} color={seriesColors.failed} />
            <span className="flow-label">{t('analytics.capitalFlow.redirected')}</span>
          </div>
          <div className="flow-value an-text-failed">{amountValue(2400)}</div>
          <div className="flow-caption">
            {t('analytics.capitalFlow.redirectedCaption', { count: formatNumber(4) })}
          </div>
        </Card>

        <Card>
          <div className="flow-head">
            <DollarSign size={17} color="var(--muted)" />
            <span className="flow-label">{t('analytics.capitalFlow.feeSummary')}</span>
          </div>
          <div className="flow-value">{amountValue(124)}</div>
          <div className="flow-caption">
            {t('analytics.capitalFlow.feeCaption', { percent: formatPercent(1) })}
          </div>
        </Card>
      </div>
    </div>
  )
}
