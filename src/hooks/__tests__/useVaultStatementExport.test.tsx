import { describe, expect, it, vi, beforeEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { Vault } from '../../types/vault'

const { jsPDFImport, jsPDFCtor, pdfDoc, loggerError, recordedText } = vi.hoisted(() => {
  const textCalls: string[] = []
  const doc = {
    setFillColor: vi.fn(),
    rect: vi.fn(),
    setTextColor: vi.fn(),
    setFontSize: vi.fn(),
    setFont: vi.fn(),
    text: vi.fn((text: string | string[]) => {
      textCalls.push(Array.isArray(text) ? text.join('\n') : String(text))
    }),
    setDrawColor: vi.fn(),
    setLineWidth: vi.fn(),
    line: vi.fn(),
    save: vi.fn(),
    splitTextToSize: vi.fn((text: string) => [String(text)]),
    addPage: vi.fn(),
    setPage: vi.fn(),
    getNumberOfPages: vi.fn(() => 1),
  }
  const ctor = vi.fn(() => doc)
  const factory = vi.fn(() => ({ default: ctor }))
  return {
    jsPDFImport: factory,
    jsPDFCtor: ctor,
    pdfDoc: doc,
    loggerError: vi.fn(),
    recordedText: textCalls,
  }
})

vi.mock('jspdf', jsPDFImport)

const vault: Vault = {
  id: 'vault-1',
  name: 'Alpha Vault',
  status: 'active',
  amount: 1234.1234567,
  rawAmount: '1234.1234567',
  currency: 'USDC',
  createdAt: '2026-01-02T03:04:05.000Z',
  deadline: '2026-06-30T23:59:59.000Z',
  creatorAddress: 'GCREATORAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  verifierAddress: 'GVERIFIERAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  successAddress: 'GSUCCESSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  failureAddress: 'GFAILUREAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  contractAddress: 'CCONTRACTAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  milestones: [
    {
      id: 'm1',
      title: 'Design phase',
      description: 'Ship designs',
      criteria: 'Approved designs',
      status: 'pending',
      dueDate: '2026-02-01T12:00:00.000Z',
    },
    {
      id: 'm2',
      title: 'Build phase',
      description: 'Ship code',
      criteria: 'Merged PR',
      status: 'pending',
      dueDate: '2026-05-01T12:00:00.000Z',
    },
  ],
  transactions: [
    {
      id: 't1',
      type: 'create',
      hash: 'a'.repeat(64),
      timestamp: '2026-01-02T03:04:06.000Z',
      rawAmount: '1234.1234567',
      amount: 1234.1234567,
    },
  ],
}

beforeEach(() => {
  jsPDFImport.mockClear()
  jsPDFCtor.mockClear()
  pdfDoc.save.mockClear()
  pdfDoc.text.mockClear()
  recordedText.length = 0
  loggerError.mockClear()
})

describe('useVaultStatementExport', () => {
  it('lazily imports jspdf and saves the vault statement PDF', async () => {
    const { useVaultStatementExport } = await import('../useVaultStatementExport')
    const { result } = renderHook(() => useVaultStatementExport(vault))

    expect(jsPDFImport).toHaveBeenCalledTimes(0)
    expect(result.current.exportError).toBeNull()

    await act(async () => {
      await result.current.exportStatement()
    })

    expect(jsPDFImport).toHaveBeenCalledTimes(1)
    expect(jsPDFCtor).toHaveBeenCalledWith({ unit: 'mm', format: 'a4' })
    expect(pdfDoc.save).toHaveBeenCalledWith('disciplr-vault-vault-1-statement.pdf')

    const rendered = recordedText.join('\n')
    expect(rendered).toContain('Alpha Vault')
    expect(rendered).toContain('Design phase')
    expect(rendered).toContain('Build phase')
    expect(rendered).toContain('1,234.1234567 USDC')
    expect(result.current.exportError).toBeNull()
    expect(result.current.isExportLoading).toBe(false)
  })

  it('shows an inline error and logs without vault data when jsPDF fails to load', async () => {
    vi.resetModules()
    vi.doMock('jspdf', () => {
      throw new Error('chunk load failed')
    })
    vi.doMock('../../utils/logger', () => ({
      logger: { error: loggerError },
    }))

    const mod = await import('../useVaultStatementExport')
    const { result } = renderHook(() => mod.useVaultStatementExport(vault))

    await act(async () => {
      await expect(result.current.exportStatement()).resolves.toBeUndefined()
    })

    expect(result.current.exportError).toBe(mod.VAULT_STATEMENT_EXPORT_ERROR)
    expect(result.current.isExportLoading).toBe(false)
    expect(loggerError).toHaveBeenCalled()

    const logged = JSON.stringify(loggerError.mock.calls)
    expect(logged).not.toContain(vault.name)
    expect(logged).not.toContain(vault.creatorAddress)
    expect(logged).not.toContain(vault.successAddress)
  })
})
