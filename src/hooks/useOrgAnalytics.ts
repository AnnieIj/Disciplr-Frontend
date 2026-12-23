import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiGetOrgAnalytics, apiGetOrgRisk, isApiEnabled, type OrgAnalytics, type OrgRiskAnalytics } from '../services/api'
import type { Period } from '../pages/analyticsData'
import type { DateRangeResult } from '../pages/analyticsValidation'
import { logger } from '../utils/logger'
import { useOnRecovered } from './useOnRecovered'

interface LoadState<T> {
  key: string
  data: T | null
  loading: boolean
  error: string | null
}

function getRiskRange(period: Period, dateRange: DateRangeResult): { from?: string; to?: string } {
  if (dateRange.status === 'valid') {
    const end = new Date(dateRange.to)
    end.setHours(23, 59, 59, 999)
    return { from: dateRange.from.toISOString(), to: end.toISOString() }
  }
  if (period === 'All') return {}

  const end = new Date()
  const from = new Date(end)
  from.setDate(from.getDate() - (period === '7d' ? 7 : period === '30d' ? 30 : period === '90d' ? 90 : 365))
  return { from: from.toISOString(), to: end.toISOString() }
}

export function useOrgAnalytics(
  orgId: string | undefined,
  period: Period,
  dateRange: DateRangeResult,
  isDemo: boolean,
) {
  const available = Boolean(orgId) && isApiEnabled() && !isDemo
  const riskRange = useMemo(() => getRiskRange(period, dateRange), [dateRange, period])
  const riskKey = `${orgId ?? ''}:${riskRange.from ?? ''}:${riskRange.to ?? ''}`
  const analyticsKey = orgId ?? ''
  const [analyticsRetryCount, setAnalyticsRetryCount] = useState(0)
  const [riskRetryCount, setRiskRetryCount] = useState(0)
  const [analyticsState, setAnalyticsState] = useState<LoadState<OrgAnalytics>>({
    key: '',
    data: null,
    loading: false,
    error: null,
  })
  const [riskState, setRiskState] = useState<LoadState<OrgRiskAnalytics>>({
    key: '',
    data: null,
    loading: false,
    error: null,
  })

  const retryAnalytics = useCallback(() => setAnalyticsRetryCount((count) => count + 1), [])
  const retryRisk = useCallback(() => setRiskRetryCount((count) => count + 1), [])
  const retry = useCallback(() => {
    retryAnalytics()
    retryRisk()
  }, [retryAnalytics, retryRisk])

  useEffect(() => {
    if (!available || !orgId) {
      setAnalyticsState({ key: analyticsKey, data: null, loading: false, error: null })
      return
    }

    const controller = new AbortController()
    setAnalyticsState({ key: analyticsKey, data: null, loading: true, error: null })
    apiGetOrgAnalytics(orgId, controller.signal)
      .then((data) => setAnalyticsState({ key: analyticsKey, data, loading: false, error: null }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const message = error instanceof Error ? error.message : String(error)
        logger.error('[org-analytics] data_load_failed', { orgId, message })
        setAnalyticsState({
          key: analyticsKey,
          data: null,
          loading: false,
          error: 'Organization analytics could not be loaded.',
        })
      })

    return () => controller.abort()
  }, [analyticsKey, analyticsRetryCount, available, orgId])

  useEffect(() => {
    if (!available || !orgId) {
      setRiskState({ key: riskKey, data: null, loading: false, error: null })
      return
    }

    const controller = new AbortController()
    setRiskState({ key: riskKey, data: null, loading: true, error: null })
    apiGetOrgRisk(orgId, riskRange, controller.signal)
      .then((data) => setRiskState({ key: riskKey, data, loading: false, error: null }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const message = error instanceof Error ? error.message : String(error)
        logger.error('[org-analytics] risk_load_failed', { orgId, message })
        setRiskState({
          key: riskKey,
          data: null,
          loading: false,
          error: 'Organization risk analytics could not be loaded.',
        })
      })

    return () => controller.abort()
  }, [available, orgId, riskKey, riskRange, riskRetryCount])

  useOnRecovered(retry)

  const currentAnalytics = analyticsState.key === analyticsKey ? analyticsState : null
  const currentRisk = riskState.key === riskKey ? riskState : null
  const unavailableReason = !orgId
    ? 'Select an organization to view team analytics.'
    : isDemo
      ? 'Team analytics are unavailable in demo mode.'
      : !isApiEnabled()
        ? 'Team analytics require a configured API connection.'
        : null

  return {
    unavailableReason,
    analytics: currentAnalytics?.data ?? null,
    isLoading: available && (currentAnalytics?.loading ?? true),
    error: currentAnalytics?.error ?? null,
    retryAnalytics,
    risk: currentRisk?.data ?? null,
    isRiskLoading: available && (currentRisk?.loading ?? true),
    riskError: currentRisk?.error ?? null,
    retryRisk,
  }
}
