import { parseGoalInput } from '../pages/analyticsValidation'

export const DEFAULT_GOAL_RATE = '90'
export const DEFAULT_GOAL_CAPITAL = '5000'
export const RATE_GOAL_BOUNDS = { min: 0, max: 100 }
export const CAPITAL_GOAL_BOUNDS = { min: 0, max: 1_000_000_000 }
export const SHARED_ANALYTICS_GOALS_KEY = 'disciplr:analytics-goals:shared'
export const ANALYTICS_GOALS_KEY_PREFIX = 'disciplr:analytics-goals:'

export type AnalyticsGoals = {
  goalRate: string
  goalCapital: string
}

export const DEFAULT_ANALYTICS_GOALS: AnalyticsGoals = {
  goalRate: DEFAULT_GOAL_RATE,
  goalCapital: DEFAULT_GOAL_CAPITAL,
}

export function analyticsGoalsStorageKey(address?: string | null): string {
  const normalizedAddress = address?.trim()
  return normalizedAddress
    ? `${ANALYTICS_GOALS_KEY_PREFIX}${normalizedAddress}`
    : SHARED_ANALYTICS_GOALS_KEY
}

function validatedGoal(raw: unknown, bounds: typeof RATE_GOAL_BOUNDS, fallback: string): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return fallback
  const result = parseGoalInput(String(raw), bounds)
  return result.value === null ? fallback : String(result.value)
}

/** Read and validate goals for a wallet, falling back safely when storage is unavailable. */
export function readGoals(address?: string | null): AnalyticsGoals {
  if (typeof window === 'undefined') return { ...DEFAULT_ANALYTICS_GOALS }

  try {
    const stored = window.localStorage.getItem(analyticsGoalsStorageKey(address))
    if (!stored) return { ...DEFAULT_ANALYTICS_GOALS }

    const parsed: unknown = JSON.parse(stored)
    if (typeof parsed !== 'object' || parsed === null) return { ...DEFAULT_ANALYTICS_GOALS }

    const values = parsed as Record<string, unknown>
    return {
      goalRate: validatedGoal(values.goalRate, RATE_GOAL_BOUNDS, DEFAULT_GOAL_RATE),
      goalCapital: validatedGoal(values.goalCapital, CAPITAL_GOAL_BOUNDS, DEFAULT_GOAL_CAPITAL),
    }
  } catch {
    return { ...DEFAULT_ANALYTICS_GOALS }
  }
}

/** Persist only a complete, valid pair. Storage failures never affect in-memory state. */
export function writeGoals(address: string | null | undefined, goals: AnalyticsGoals): void {
  if (typeof window === 'undefined') return

  const rate = parseGoalInput(goals.goalRate, RATE_GOAL_BOUNDS)
  const capital = parseGoalInput(goals.goalCapital, CAPITAL_GOAL_BOUNDS)
  if (rate.value === null || capital.value === null) return

  try {
    window.localStorage.setItem(analyticsGoalsStorageKey(address), JSON.stringify({
      goalRate: String(rate.value),
      goalCapital: String(capital.value),
    }))
  } catch {
    // Restricted storage (e.g. Safari private mode) must not block Analytics.
  }
}
