import { useCallback, useEffect, useRef, useState } from 'react'
import { logger } from '../utils/logger'

export type CopyStatus = 'idle' | 'copied' | 'error'

export interface UseCopyToClipboardOptions {
  /** Duration in milliseconds before the `'copied'` status resets to `'idle'`. */
  resetDelayMs?: number
}

export interface UseCopyToClipboardResult {
  status: CopyStatus
  copy: (text: string) => Promise<boolean>
  reset: () => void
}

const DEFAULT_RESET_DELAY_MS = 2000

/**
 * Shared clipboard helper with single-flight confirmation timing, unmount
 * cleanup, and error fallback when the Clipboard API is unavailable or rejects.
 */
export function useCopyToClipboard(
  options: UseCopyToClipboardOptions = {},
): UseCopyToClipboardResult {
  const { resetDelayMs = DEFAULT_RESET_DELAY_MS } = options
  const [status, setStatus] = useState<CopyStatus>('idle')
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mountedRef = useRef(true)
  const copyIdRef = useRef(0)

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearTimer()
    }
  }, [clearTimer])

  const reset = useCallback(() => {
    copyIdRef.current += 1
    clearTimer()
    setStatus('idle')
  }, [clearTimer])

  const copy = useCallback(
    async (text: string): Promise<boolean> => {
      const currentId = ++copyIdRef.current
      clearTimer()

      if (
        typeof navigator === 'undefined' ||
        typeof navigator.clipboard?.writeText !== 'function'
      ) {
        logger.error('Clipboard API unavailable')
        setStatus('error')
        return false
      }

      try {
        await navigator.clipboard.writeText(text)
        if (!mountedRef.current || copyIdRef.current !== currentId) {
          return false
        }
        setStatus('copied')
        timerRef.current = setTimeout(() => {
          timerRef.current = null
          if (mountedRef.current && copyIdRef.current === currentId) {
            setStatus('idle')
          }
        }, resetDelayMs)
        return true
      } catch (err) {
        logger.error('Failed to copy', err)
        if (mountedRef.current && copyIdRef.current === currentId) {
          setStatus('error')
        }
        return false
      }
    },
    [clearTimer, resetDelayMs],
  )

  return { status, copy, reset }
}
