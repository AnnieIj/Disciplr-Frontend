import { useMemo } from 'react'
import type { KpiMetrics } from '../../utils/analyticsKpis'
import { computeBenchmarkData, type BenchmarkMetricId } from '../analyticsData'
import { useT, type MessageKey } from '../../i18n'
import { formatNumber } from '../../utils/format'
import { Card, SectionTitle } from './AnalyticsPrimitives'

const METRIC_KEYS: Record<BenchmarkMetricId, MessageKey> = {
  successRate: 'analytics.benchmark.metrics.successRate',
  avgDuration: 'analytics.benchmark.metrics.avgDuration',
  streak: 'analytics.benchmark.metrics.streak',
  milestonesPerMonth: 'analytics.benchmark.metrics.milestonesPerMonth',
}

export function BenchmarkSection({
  kpis,
}: {
  kpis: KpiMetrics
}) {
  const t = useT()
  const benchmarkData = useMemo(() => computeBenchmarkData(kpis), [kpis])
  const unitLabel = (unit: '%' | 'd' | '') =>
    unit === 'd' ? t('analytics.benchmark.unitDays') : unit

  return (
    <div className="analytics-section">
      <SectionTitle>{t('analytics.benchmark.title')}</SectionTitle>
      <Card>
        <div className="bench-grid bench-grid--benchmark">
          {benchmarkData.map((item, i) => (
            <div key={i}>
              <div className="bench-head">
                <span className="bench-metric">{t(METRIC_KEYS[item.id])}</span>
                <span
                  className={`bench-delta ${item.you >= item.platform ? 'an-text-success' : 'an-text-failed'}`}
                >
                  {t('analytics.benchmark.youValue', {
                    direction: item.you >= item.platform ? '↑' : '↓',
                    value: `${formatNumber(item.you)}${unitLabel(item.unit)}`,
                  })}
                </span>
              </div>
              {/* Your bar */}
              <div className="bench-bar-block">
                <div className="bench-bar-label an-text-success">
                  {t('analytics.benchmark.you')}
                </div>
                <div className="progress-track">
                  <div
                    className="disciplr-progress-bar progress-bar an-bg-success"
                    style={{
                      width: `${Math.min((item.you / (Math.max(item.you, item.platform) * 1.2)) * 100, 100)}%`,
                    }}
                  />
                </div>
              </div>
              {/* Platform bar */}
              <div>
                <div className="bench-bar-label an-text-muted">
                  {t('analytics.benchmark.platformAvg')}
                </div>
                <div className="progress-track">
                  <div
                    className="progress-bar an-bg-muted"
                    style={{
                      width: `${Math.min((item.platform / (Math.max(item.you, item.platform) * 1.2)) * 100, 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
