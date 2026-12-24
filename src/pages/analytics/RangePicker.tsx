import type { Period } from '../../utils/periodParam'
import { useT, type MessageKey } from '../../i18n'

const PERIODS: Period[] = ['7d', '30d', '90d', '1y', 'All']

const PERIOD_LABEL_KEYS: Record<Period, MessageKey> = {
  '7d': 'analytics.period.7d',
  '30d': 'analytics.period.30d',
  '90d': 'analytics.period.90d',
  '1y': 'analytics.period.1y',
  All: 'analytics.period.all',
}

const RANGE_ERROR_KEYS: Record<string, MessageKey> = {
  'Enter valid start and end dates.': 'analytics.range.errorValidDates',
  'Start date must be on or before end date.': 'analytics.range.errorOrder',
}

export type RangePickerProps = {
  period: Period
  customFrom: string
  customTo: string
  customRangeActive: boolean
  dateRangeError: string | null
  showComparison: boolean
  showMovingAverage: boolean
  movingAverageWindow: number
  onPeriodSelect: (period: Period) => void
  onFromChange: (value: string) => void
  onToChange: (value: string) => void
  onClearRange: () => void
  onToggleComparison: () => void
  onToggleMovingAverage: () => void
}

/**
 * Period presets, the custom date-range inputs (including their validation
 * message) and the comparison / moving-average view toggles.
 */
export function RangePicker({
  period,
  customFrom,
  customTo,
  customRangeActive,
  dateRangeError,
  showComparison,
  showMovingAverage,
  movingAverageWindow,
  onPeriodSelect,
  onFromChange,
  onToChange,
  onClearRange,
  onToggleComparison,
  onToggleMovingAverage,
}: RangePickerProps) {
  const t = useT()
  const translatedRangeError = dateRangeError
    ? (RANGE_ERROR_KEYS[dateRangeError] ? t(RANGE_ERROR_KEYS[dateRangeError]) : dateRangeError)
    : null
  const rangeInputState = customRangeActive
    ? ' is-active'
    : dateRangeError
      ? ' is-invalid'
      : ''

  return (
    <>
      {/* Period Toggle Buttons */}
      <div className="analytics-period-group">
        {PERIODS.map((p) => (
          <button
            key={p}
            className={`period-btn${period === p && !customRangeActive ? ' active' : ''}${
              customRangeActive ? ' is-dimmed' : ''
            }`}
            onClick={() => {
              onPeriodSelect(p)
              // Clicking a preset clears the custom range
              onClearRange()
            }}
            aria-pressed={period === p && !customRangeActive}
          >
            {t(PERIOD_LABEL_KEYS[p])}
          </button>
        ))}
      </div>

      {/* Divider */}
      <div className="analytics-divider" />

      {/* Custom Date Range */}
      <div className="analytics-custom-range">
        <span className={`analytics-custom-label${customRangeActive ? ' is-active' : ''}`}>
          {t('analytics.range.custom')}
        </span>
        <input
          type="date"
          className={`analytics-input${rangeInputState}`}
          value={customFrom}
          onChange={(e) => onFromChange(e.target.value)}
          aria-label={t('analytics.range.startAria')}
          aria-invalid={dateRangeError ? true : undefined}
          aria-describedby={dateRangeError ? 'custom-range-error' : undefined}
        />
        <span className="analytics-range-arrow">→</span>
        <input
          type="date"
          className={`analytics-input${rangeInputState}`}
          value={customTo}
          min={customFrom || undefined}
          onChange={(e) => onToChange(e.target.value)}
          aria-label={t('analytics.range.endAria')}
          aria-invalid={dateRangeError ? true : undefined}
          aria-describedby={dateRangeError ? 'custom-range-error' : undefined}
        />
        {customRangeActive && (customFrom || customTo) && (
          <button className="action-btn analytics-clear-btn" onClick={onClearRange} aria-label={t('analytics.range.clearAria')}>
            {t('analytics.range.clear')}
          </button>
        )}
        {translatedRangeError && (
          <span id="custom-range-error" role="alert" className="analytics-range-error">
            {translatedRangeError}
          </span>
        )}
      </div>

      {/* Divider */}
      <div className="analytics-divider" />

      {/* Compare Toggle */}
      <button
        className={`toggle-btn${showComparison ? ' active' : ''}`}
        onClick={onToggleComparison}
        aria-pressed={showComparison}
      >
        {showComparison ? '✓' : ''} {t('analytics.range.compare')}
      </button>
      <button
        className={`toggle-btn${showMovingAverage ? ' active' : ''}`}
        onClick={onToggleMovingAverage}
        aria-pressed={showMovingAverage}
        title={t('analytics.range.movingAvgTitle', { count: movingAverageWindow })}
      >
        {showMovingAverage ? '✓' : ''} {t('analytics.range.movingAvg')}
      </button>
    </>
  )
}
