import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ApiError,
  apiDownloadExport,
  apiGetExportStatus,
  apiQueueExport,
  computeBackoffMs,
  type ServerExportStatus,
} from '../services/api'
import { useToastStore } from '../Zustand/toastStore'
import { logger } from '../utils/logger'

export type ServerExportPhase = 'idle' | 'queued' | 'running' | 'ready' | 'failed'

export type ServerExportState = {
  phase: ServerExportPhase
  progress: number | null
  message: string | null
}

type StoredExport = {
  jobId: string
  startedAt: number
}

type ActiveRun = {
  walletAddress: string
  owner: symbol
  controller: AbortController
}

const STORAGE_PREFIX = 'disciplr:analytics-export:'
const EXPORT_TIME_LIMIT_MS = 10 * 60 * 1000
const POLL_BASE_MS = 1000
const MAX_POLL_MS = 30_000
const activeWalletRuns = new Map<string, symbol>()
const IDLE_STATE: ServerExportState = { phase: 'idle', progress: null, message: null }

class ExportTimeLimitError extends Error {
  constructor() {
    super('Export exceeded the time limit.')
    this.name = 'ExportTimeLimitError'
  }
}

function storageKey(walletAddress: string): string {
  return `${STORAGE_PREFIX}${walletAddress.toLowerCase()}`
}

function readStoredExport(walletAddress: string): StoredExport | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey(walletAddress))
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('jobId' in parsed) ||
      typeof parsed.jobId !== 'string' ||
      !parsed.jobId.trim() ||
      !('startedAt' in parsed) ||
      typeof parsed.startedAt !== 'number' ||
      !Number.isFinite(parsed.startedAt)
    ) {
      window.sessionStorage.removeItem(storageKey(walletAddress))
      return null
    }
    return { jobId: parsed.jobId, startedAt: parsed.startedAt }
  } catch (error) {
    logger.warn('Unable to restore the pending analytics export from session storage', error)
    return null
  }
}

function writeStoredExport(walletAddress: string, value: StoredExport): void {
  try {
    window.sessionStorage.setItem(storageKey(walletAddress), JSON.stringify(value))
  } catch (error) {
    logger.warn('Unable to persist the pending analytics export in session storage', error)
  }
}

function removeStoredExport(walletAddress: string): void {
  try {
    window.sessionStorage.removeItem(storageKey(walletAddress))
  } catch (error) {
    logger.warn('Unable to clear the pending analytics export from session storage', error)
  }
}

function announceCompletion(message: string): void {
  try {
    useToastStore.getState().push({ message, variant: 'success' })
  } catch (error) {
    logger.warn('Unable to announce the analytics export update', error)
  }
}

function isAborted(signal: AbortSignal): boolean {
  return signal.aborted
}

function downloadBlob(blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'disciplr-full-export.zip'
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function clampProgress(status: ServerExportStatus): number | null {
  return 'progress' in status && typeof status.progress === 'number'
    ? Math.max(0, Math.min(100, status.progress))
    : null
}

export function useServerExport(walletAddress: string | null, enabled: boolean) {
  const [state, setState] = useState<ServerExportState>(IDLE_STATE)
  const runRef = useRef<ActiveRun | null>(null)

  const launchRun = useCallback((wallet: string, stored?: StoredExport) => {
    if (runRef.current || activeWalletRuns.has(wallet)) return

    const owner = Symbol('server-export')
    const controller = new AbortController()
    const activeRun: ActiveRun = { walletAddress: wallet, owner, controller }
    runRef.current = activeRun
    activeWalletRuns.set(wallet, owner)
    setState({ phase: 'queued', progress: null, message: 'Preparing your full export…' })

    const updateState = (next: ServerExportState) => {
      if (runRef.current?.owner === owner) setState(next)
    }

    void (async () => {
      let exportRecord = stored
      let deadlineTimer: number | undefined

      try {
        if (!exportRecord) {
          const queued = await apiQueueExport(controller.signal)
          if (isAborted(controller.signal)) return
          exportRecord = { jobId: queued.jobId, startedAt: Date.now() }
          writeStoredExport(wallet, exportRecord)
        }

        const remainingMs = exportRecord.startedAt + EXPORT_TIME_LIMIT_MS - Date.now()
        if (remainingMs <= 0) throw new ExportTimeLimitError()
        deadlineTimer = window.setTimeout(
          () => controller.abort(new ExportTimeLimitError()),
          remainingMs,
        )

        let attempt = 0
        while (!isAborted(controller.signal)) {
          const status = await apiGetExportStatus(exportRecord.jobId, controller.signal)
          if (isAborted(controller.signal)) return

          if (status.status === 'failed') {
            removeStoredExport(wallet)
            const message = 'The server could not create your full export. Please try again.'
            updateState({ phase: 'failed', progress: null, message })
            return
          }

          if (status.status === 'completed') {
            const blob = await apiDownloadExport(exportRecord.jobId, controller.signal)
            if (isAborted(controller.signal)) return
            downloadBlob(blob)
            removeStoredExport(wallet)
            const message = 'Your full export is ready and downloading.'
            updateState({ phase: 'ready', progress: 100, message })
            announceCompletion(message)
            return
          }

          const progress = clampProgress(status)
          const message = status.status === 'queued'
            ? 'Your full export is queued.'
            : 'Your full export is being prepared.'
          updateState({ phase: status.status, progress, message })

          const waitMs = Math.min(computeBackoffMs(attempt, POLL_BASE_MS), MAX_POLL_MS)
          attempt += 1
          await new Promise<void>((resolve, reject) => {
            if (controller.signal.aborted) {
              reject(controller.signal.reason)
              return
            }
            const timer = window.setTimeout(() => {
              controller.signal.removeEventListener('abort', onAbort)
              resolve()
            }, waitMs)
            const onAbort = () => {
              window.clearTimeout(timer)
              reject(controller.signal.reason)
            }
            controller.signal.addEventListener('abort', onAbort, { once: true })
          })
        }
      } catch (error) {
        if (controller.signal.aborted && !(controller.signal.reason instanceof ExportTimeLimitError)) {
          return
        }
        if (error instanceof ExportTimeLimitError || controller.signal.reason instanceof ExportTimeLimitError) {
          removeStoredExport(wallet)
          const message = 'Your full export took too long. Please try again.'
          updateState({ phase: 'failed', progress: null, message })
          return
        }
        const message = error instanceof ApiError && error.status === 429
          ? 'You have reached the export limit. Please try again later.'
          : 'Unable to complete your full export. Please try again.'
        if (error instanceof ApiError && error.status === 429) removeStoredExport(wallet)
        updateState({ phase: 'failed', progress: null, message })
      } finally {
        if (deadlineTimer !== undefined) window.clearTimeout(deadlineTimer)
        if (activeWalletRuns.get(wallet) === owner) activeWalletRuns.delete(wallet)
        if (runRef.current?.owner === owner) runRef.current = null
      }
    })()
  }, [])

  const startExport = useCallback(() => {
    if (!walletAddress || !enabled || runRef.current) return
    launchRun(walletAddress, readStoredExport(walletAddress) ?? undefined)
  }, [enabled, launchRun, walletAddress])

  const cancelExport = useCallback(() => {
    const activeRun = runRef.current
    if (!activeRun || activeRun.walletAddress !== walletAddress) return
    activeRun.controller.abort()
    removeStoredExport(activeRun.walletAddress)
    if (activeWalletRuns.get(activeRun.walletAddress) === activeRun.owner) {
      activeWalletRuns.delete(activeRun.walletAddress)
    }
    runRef.current = null
    setState(IDLE_STATE)
  }, [walletAddress])

  useEffect(() => {
    if (!walletAddress || !enabled) {
      setState(IDLE_STATE)
      return
    }

    const pending = readStoredExport(walletAddress)
    if (pending) launchRun(walletAddress, pending)
    else setState(IDLE_STATE)

    return () => {
      const activeRun = runRef.current
      if (activeRun?.walletAddress !== walletAddress) return
      activeRun.controller.abort()
      if (activeWalletRuns.get(walletAddress) === activeRun.owner) {
        activeWalletRuns.delete(walletAddress)
      }
      runRef.current = null
    }
  }, [enabled, launchRun, walletAddress])

  return {
    ...state,
    isRunning: state.phase === 'queued' || state.phase === 'running',
    startExport,
    cancelExport,
  }
}
