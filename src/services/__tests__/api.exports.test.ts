import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  apiDownloadExport,
  apiGetExportStatus,
  apiQueueExport,
} from '../api'

describe('server export API', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.stubEnv('VITE_API', 'https://api.test/api')
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('queues an export through the authenticated endpoint', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { jobId: 'job-1' } }), { status: 202 }),
    )

    await expect(apiQueueExport()).resolves.toEqual({ jobId: 'job-1' })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.test/api/exports/me',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: '{}',
      }),
    )
  })

  it('reads job status and encodes the job id in the path', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { status: 'running', progress: 35 } }), { status: 200 }),
    )

    await expect(apiGetExportStatus('job/1')).resolves.toEqual({
      status: 'running',
      progress: 35,
    })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.test/api/exports/status/job%2F1',
      expect.objectContaining({ credentials: 'include' }),
    )
  })

  it('downloads the export as a blob without putting a token in the URL', async () => {
    fetchMock.mockResolvedValueOnce(new Response('archive-bytes', { status: 200 }))

    const blob = await apiDownloadExport('job-1')

    expect(await blob.text()).toBe('archive-bytes')
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.test/api/exports/job-1/download',
      expect.objectContaining({ credentials: 'include' }),
    )
    expect(fetchMock.mock.calls[0][0]).not.toContain('?')
  })

  it('preserves quota status from the queue endpoint', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'quota reached' }), { status: 429 }),
    )

    await expect(apiQueueExport()).rejects.toMatchObject<ApiError>({
      status: 429,
    })
  })
})
