// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import Analytics from '../Analytics'
import { analyticsGoalsStorageKey, writeGoals } from '../../utils/analyticsGoals'

const walletState = vi.hoisted(() => ({
  current: { address: 'wallet-A', isDemo: false },
}))

vi.mock('../../context/WalletContext', () => ({
  useOptionalWallet: () => walletState.current,
}))
vi.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }))
vi.mock('../../utils/usePrefersReducedMotion', () => ({ usePrefersReducedMotion: () => false }))
vi.mock('../../hooks/useAnalyticsData', () => ({
  useAnalyticsData: () => ({
    chartData: [],
    prevChartData: [],
    vaultStatusData: [],
    isLoading: false,
    error: null,
    retry: vi.fn(),
  }),
}))
vi.mock('../../hooks/useAnalyticsExport', () => ({
  useAnalyticsExport: () => ({
    exportCsv: vi.fn(),
    exportPdf: vi.fn(),
    isExportLoading: false,
    exportError: null,
  }),
}))
vi.mock('../analytics/RangePicker', () => ({ RangePicker: () => null }))
vi.mock('../analytics/ExportMenu', () => ({ ExportMenu: () => null }))
vi.mock('../analytics/KpiGrid', () => ({ KpiGrid: () => null }))
vi.mock('../analytics/PerformanceSection', () => ({ PerformanceSection: () => null }))
vi.mock('../analytics/VaultAnalyticsSection', () => ({ VaultAnalyticsSection: () => null }))
vi.mock('../analytics/BehavioralInsightsSection', () => ({ BehavioralInsightsSection: () => null }))
vi.mock('../analytics/CapitalFlowSection', () => ({ CapitalFlowSection: () => null }))
vi.mock('../analytics/BenchmarkSection', () => ({ BenchmarkSection: () => null }))
vi.mock('../analytics/TeamAnalyticsSection', () => ({ TeamAnalyticsSection: () => null }))

describe('Analytics goal persistence', () => {
  beforeEach(() => {
    window.localStorage.clear()
    walletState.current = { address: 'wallet-A', isDemo: false }
  })

  afterEach(() => cleanup())

  it('restores a stored goal and reloads the correct values on wallet switch', () => {
    writeGoals('wallet-A', { goalRate: '75', goalCapital: '12000' })
    writeGoals('wallet-B', { goalRate: '65', goalCapital: '18000' })

    const view = render(<MemoryRouter><Analytics /></MemoryRouter>)
    expect(screen.getByLabelText('Target success rate')).toHaveValue(75)
    expect(screen.getByLabelText('Target capital locked')).toHaveValue(12000)

    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const rateInput = screen.getByLabelText('Target success rate')
    fireEvent.change(rateInput, { target: { value: '82' } })
    expect(setItem).not.toHaveBeenCalled()
    fireEvent.blur(rateInput)
    expect(JSON.parse(window.localStorage.getItem(analyticsGoalsStorageKey('wallet-A')) ?? '{}'))
      .toEqual({ goalRate: '82', goalCapital: '12000' })

    walletState.current = { address: 'wallet-B', isDemo: false }
    view.rerender(<MemoryRouter><Analytics /></MemoryRouter>)
    expect(screen.getByLabelText('Target success rate')).toHaveValue(65)
    expect(screen.getByLabelText('Target capital locked')).toHaveValue(18000)

    expect(window.localStorage.getItem(analyticsGoalsStorageKey('wallet-A'))).toContain('"goalRate":"82"')
  })

  it('resets and immediately persists the default goals', () => {
    writeGoals('wallet-A', { goalRate: '75', goalCapital: '12000' })

    render(<MemoryRouter><Analytics /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Reset goals' }))

    expect(screen.getByLabelText('Target success rate')).toHaveValue(90)
    expect(screen.getByLabelText('Target capital locked')).toHaveValue(5000)
    expect(JSON.parse(window.localStorage.getItem(analyticsGoalsStorageKey('wallet-A')) ?? '{}'))
      .toEqual({ goalRate: '90', goalCapital: '5000' })
  })
})
