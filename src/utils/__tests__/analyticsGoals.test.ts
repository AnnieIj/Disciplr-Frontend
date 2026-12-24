// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  analyticsGoalsStorageKey,
  DEFAULT_ANALYTICS_GOALS,
  readGoals,
  writeGoals,
} from '../analyticsGoals'

describe('analyticsGoals', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('returns defaults when storage is empty', () => {
    expect(readGoals('GABC')).toEqual(DEFAULT_ANALYTICS_GOALS)
  })

  it('validates stored goal values and falls back per field', () => {
    window.localStorage.setItem(analyticsGoalsStorageKey('GABC'), JSON.stringify({
      goalRate: '150',
      goalCapital: '20000',
    }))

    expect(readGoals('GABC')).toEqual({ goalRate: '90', goalCapital: '20000' })

    window.localStorage.setItem(analyticsGoalsStorageKey('GABC'), JSON.stringify({
      goalRate: '75',
      goalCapital: '1000000001',
    }))
    expect(readGoals('GABC')).toEqual({ goalRate: '75', goalCapital: '5000' })
  })

  it('does not return goals stored for a different wallet', () => {
    writeGoals('wallet-A', { goalRate: '75', goalCapital: '12000' })

    expect(readGoals('wallet-A')).toEqual({ goalRate: '75', goalCapital: '12000' })
    expect(readGoals('wallet-B')).toEqual(DEFAULT_ANALYTICS_GOALS)
  })

  it('uses the shared key when no wallet is connected', () => {
    expect(analyticsGoalsStorageKey(null)).toBe('disciplr:analytics-goals:shared')
    writeGoals(undefined, { goalRate: '80', goalCapital: '9000' })

    expect(readGoals(null)).toEqual({ goalRate: '80', goalCapital: '9000' })
  })

  it('swallows storage read and write exceptions', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(readGoals('GABC')).toEqual(DEFAULT_ANALYTICS_GOALS)

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(() => writeGoals('GABC', { goalRate: '75', goalCapital: '15000' })).not.toThrow()
  })

  it('does not write invalid goals', () => {
    writeGoals('GABC', { goalRate: '150', goalCapital: '5000' })

    expect(window.localStorage.getItem(analyticsGoalsStorageKey('GABC'))).toBeNull()
  })
})
