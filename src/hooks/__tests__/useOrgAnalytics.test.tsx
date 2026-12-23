import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiGetOrgAnalytics, apiGetOrgRisk, isApiEnabled } from '../../services/api'
import { logger } from '../../utils/logger'
import { useOrgAnalytics } from '../useOrgAnalytics'

vi.mock('../../services/api', () => ({
  apiGetOrgAnalytics: vi.fn(),
  apiGetOrgRisk: vi.fn(),
  isApiEnabled: vi.fn(),
}))

vi.mock('../useOnRecovered', () => ({ useOnRecovered: vi.fn() }))

const apiEnabled = vi.mocked(isApiEnabled)
const getAnalytics = vi.mocked(apiGetOrgAnalytics)
const getRisk = vi.mocked(apiGetOrgRisk)
const emptyRange = { status: 'empty' as const }

describe('useOrgAnalytics', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiEnabled.mockReturnValue(true)
    getAnalytics.mockResolvedValue({
      orgId: 'org-1',
      analytics: {
        totalCapital: '1200',
        successRate: 0.75,
        activeVaults: 1,
        completedVaults: 3,
        failedVaults: 1,
      },
      teamPerformance: [],
      generatedAt: '2026-12-23T00:00:00.000Z',
    })
    getRisk.mockResolvedValue({
      orgId: 'org-1',
      generatedAt: '2026-12-23T00:00:00.000Z',
      range: { startDate: '2026-11-23T00:00:00.000Z', endDate: '2026-12-23T00:00:00.000Z' },
      analytics: {
        totalVaults: 5,
        activeVaults: 1,
        resolvedVaults: 4,
        slashedVaults: 1,
        slashRate: 0.25,
        capitalAtRisk: '500',
      },
    })
    vi.spyOn(logger, 'error').mockImplementation(() => {})
  })

  afterEach(() => vi.restoreAllMocks())

  it('does not request data when no organization is selected', () => {
    const { result } = renderHook(() => useOrgAnalytics(undefined, '30d', emptyRange, false))

    expect(result.current.unavailableReason).toMatch(/select an organization/i)
    expect(getAnalytics).not.toHaveBeenCalled()
    expect(getRisk).not.toHaveBeenCalled()
  })

  it('keeps risk retry scoped to risk analytics', async () => {
    getRisk.mockRejectedValueOnce(new Error('risk unavailable'))
    const { result } = renderHook(() => useOrgAnalytics('org-1', '30d', emptyRange, false))

    await waitFor(() => expect(result.current.riskError).toBeTruthy())
    expect(result.current.analytics?.orgId).toBe('org-1')
    expect(getAnalytics).toHaveBeenCalledOnce()

    act(() => result.current.retryRisk())

    await waitFor(() => expect(result.current.risk?.orgId).toBe('org-1'))
    expect(getRisk).toHaveBeenCalledTimes(2)
    expect(getAnalytics).toHaveBeenCalledOnce()
  })

  it('does not request organization analytics in demo mode', () => {
    const { result } = renderHook(() => useOrgAnalytics('org-1', '30d', emptyRange, true))

    expect(result.current.unavailableReason).toMatch(/demo mode/i)
    expect(getAnalytics).not.toHaveBeenCalled()
    expect(getRisk).not.toHaveBeenCalled()
  })
})
