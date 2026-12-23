import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'

const mocks = vi.hoisted(() => {
  class MockApiError extends Error {
    status: number

    constructor(message: string, status: number) {
      super(message)
      this.status = status
    }
  }

  return {
    ApiError: MockApiError,
    apiQueueExport: vi.fn(),
    apiGetExportStatus: vi.fn(),
    apiDownloadExport: vi.fn(),
    computeBackoffMs: vi.fn(() => 10),
  }
})

vi.mock('../../services/api', () => mocks)

import { useServerExport } from '../useServerExport'
import { useToastStore } from '../../Zustand/toastStore'

const WALLET = 'GABC'
const STORAGE_KEY = 'disciplr:analytics-export:gabc'

beforeEach(() => {
  vi.useFakeTimers()
  sessionStorage.clear()
  useToastStore.getState().clear()
  mocks.apiQueueExport.mockReset().mockResolvedValue({ jobId: 'job-1' })
  mocks.apiGetExportStatus.mockReset()
  mocks.apiDownloadExport.mockReset().mockResolvedValue(new Blob(['export']))
  mocks.computeBackoffMs.mockClear()
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => 'blob:export'),
    revokeObjectURL: vi.fn(),
  })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})

afterEach(() => {
  vi.runOnlyPendingTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function advancePoll(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10)
    await Promise.resolve()
  })
}

async function flushPromises(): Promise<void> {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('useServerExport', () => {
  it('moves from queued to running to ready and downloads after polling', async () => {
    mocks.apiGetExportStatus
      .mockResolvedValueOnce({ status: 'queued' })
      .mockResolvedValueOnce({ status: 'running', progress: 45 })
      .mockResolvedValueOnce({ status: 'completed' })
    const { result } = renderHook(() => useServerExport(WALLET, true))

    act(() => {
      result.current.startExport()
      result.current.startExport()
    })
    await flushPromises()
    expect(mocks.apiGetExportStatus).toHaveBeenCalledTimes(1)
    expect(mocks.apiQueueExport).toHaveBeenCalledTimes(1)
    expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}')).toMatchObject({ jobId: 'job-1' })
    expect(result.current.phase).toBe('queued')
    await advancePoll()
    expect(mocks.apiGetExportStatus).toHaveBeenCalledTimes(2)
    expect(result.current.phase).toBe('running')
    expect(result.current.progress).toBe(45)
    await advancePoll()
    expect(mocks.apiDownloadExport).toHaveBeenCalledWith('job-1', expect.any(AbortSignal))
    expect(result.current.phase).toBe('ready')
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('stops polling when unmounted', async () => {
    mocks.apiGetExportStatus.mockResolvedValue({ status: 'running' })
    const { result, unmount } = renderHook(() => useServerExport(WALLET, true))

    act(() => result.current.startExport())
    await flushPromises()
    expect(mocks.apiGetExportStatus).toHaveBeenCalledTimes(1)
    unmount()
    await advancePoll()

    expect(mocks.apiGetExportStatus).toHaveBeenCalledTimes(1)
  })

  it('stops the current job when the wallet changes', async () => {
    mocks.apiGetExportStatus.mockResolvedValue({ status: 'running' })
    const { result, rerender } = renderHook(
      ({ wallet }: { wallet: string }) => useServerExport(wallet, true),
      { initialProps: { wallet: WALLET } },
    )

    act(() => result.current.startExport())
    await flushPromises()
    expect(mocks.apiGetExportStatus).toHaveBeenCalledTimes(1)
    rerender({ wallet: 'GXYZ' })
    await advancePoll()

    expect(mocks.apiGetExportStatus).toHaveBeenCalledTimes(1)
    expect(result.current.phase).toBe('idle')
  })

  it('does not queue a second export for the same wallet in another hook', async () => {
    const first = renderHook(() => useServerExport(WALLET, true))
    const second = renderHook(() => useServerExport(WALLET, true))

    act(() => {
      first.result.current.startExport()
      second.result.current.startExport()
    })
    await flushPromises()

    expect(mocks.apiQueueExport).toHaveBeenCalledTimes(1)
  })

  it('resumes the stored job without queueing another export', async () => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ jobId: 'resume-me', startedAt: Date.now() }))
    mocks.apiGetExportStatus.mockResolvedValue({ status: 'running' })

    renderHook(() => useServerExport(WALLET, true))

    await flushPromises()
    expect(mocks.apiGetExportStatus).toHaveBeenCalledWith('resume-me', expect.any(AbortSignal))
    expect(mocks.apiQueueExport).not.toHaveBeenCalled()
  })

  it('shows a distinct message when the server marks the job failed', async () => {
    mocks.apiGetExportStatus.mockResolvedValue({ status: 'failed' })
    const { result } = renderHook(() => useServerExport(WALLET, true))

    act(() => result.current.startExport())
    await flushPromises()

    expect(result.current.phase).toBe('failed')
    expect(result.current.message).toBe('The server could not create your full export. Please try again.')
  })

  it('stops polling and reports failure at the ten-minute cap', async () => {
    mocks.computeBackoffMs.mockReturnValue(30_000)
    mocks.apiGetExportStatus.mockResolvedValue({ status: 'running' })
    const { result } = renderHook(() => useServerExport(WALLET, true))

    act(() => result.current.startExport())
    await flushPromises()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
    })

    expect(result.current.phase).toBe('failed')
    expect(result.current.message).toBe('Your full export took too long. Please try again.')
  })

  it('shows a quota-specific message when the queue endpoint returns 429', async () => {
    mocks.apiQueueExport.mockRejectedValue(new mocks.ApiError('quota', 429))
    const { result } = renderHook(() => useServerExport(WALLET, true))

    act(() => result.current.startExport())

    await flushPromises()
    expect(result.current.phase).toBe('failed')
    expect(result.current.message).toBe('You have reached the export limit. Please try again later.')
    expect(result.current.message).not.toBe('The server could not create your full export. Please try again.')
  })
})
