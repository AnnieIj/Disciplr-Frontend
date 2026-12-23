import { describe, expect, it, vi } from 'vitest'
import type { Vault, VaultTransaction } from '../../types/vault'
import {
  buildVaultStatement,
  formatStatementAmount,
  formatUtcTimestamp,
  wrapPdfText,
} from '../pdf'

interface RecordedText {
  text: string
  x: number
  y: number
  page: number
  options?: unknown
}

function approximateWrap(text: string, maxWidth: number): string[] {
  const maxChars = Math.max(4, Math.floor(maxWidth / 1.6))
  const paragraphs = String(text).split(/\r?\n/)
  const lines: string[] = []
  for (const paragraph of paragraphs) {
    if (paragraph.length <= maxChars) {
      lines.push(paragraph)
      continue
    }
    for (let index = 0; index < paragraph.length; index += maxChars) {
      lines.push(paragraph.slice(index, index + maxChars))
    }
  }
  return lines.length > 0 ? lines : ['']
}

function createPdfMock() {
  const state = { pages: 1, currentPage: 1 }
  const textCalls: RecordedText[] = []

  const doc = {
    setFillColor: vi.fn(),
    rect: vi.fn(),
    setTextColor: vi.fn(),
    setFontSize: vi.fn(),
    setFont: vi.fn(),
    text: vi.fn((text: string | string[], x: number, y: number, options?: unknown) => {
      const value = Array.isArray(text) ? text.join('\n') : String(text)
      textCalls.push({ text: value, x, y, page: state.currentPage, options })
    }),
    setDrawColor: vi.fn(),
    setLineWidth: vi.fn(),
    line: vi.fn(),
    save: vi.fn(),
    splitTextToSize: vi.fn((text: string, maxWidth: number) =>
      approximateWrap(text, maxWidth),
    ),
    addPage: vi.fn(() => {
      state.pages += 1
      state.currentPage = state.pages
    }),
    setPage: vi.fn((page: number) => {
      state.currentPage = page
    }),
    getNumberOfPages: vi.fn(() => state.pages),
  }

  return { doc, state, textCalls }
}

const VALID_HASH = 'a'.repeat(64)

function makeVault(overrides: Partial<Vault> = {}): Vault {
  return {
    id: 'vault-42',
    name: 'Alpha Growth Vault',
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
        status: 'validated',
        dueDate: '2026-02-01T12:00:00.000Z',
        validatedAt: '2026-02-02T12:00:00.000Z',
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
        hash: VALID_HASH,
        timestamp: '2026-01-02T03:04:06.000Z',
        rawAmount: '1234.1234567',
        amount: 1234.1234567,
      },
    ],
    ...overrides,
  }
}

function allTextCalls(textCalls: RecordedText[]): string[] {
  return textCalls.map((call) => call.text)
}

describe('formatUtcTimestamp', () => {
  it('formats in UTC regardless of host time zone and handles invalid values', () => {
    expect(formatUtcTimestamp('2026-12-23T01:45:00.000Z')).toBe(
      '2026-12-23 01:45:00 UTC',
    )
    expect(formatUtcTimestamp(undefined)).toBe('—')
    expect(formatUtcTimestamp('not-a-date')).toBe('—')
  })
})

describe('formatStatementAmount', () => {
  it('uses formatUsdc with full 7-decimal precision', () => {
    expect(formatStatementAmount('1234.1234567', 'USDC')).toBe(
      '1,234.1234567 USDC',
    )
    expect(formatStatementAmount('0.0000001', 'USDC')).toBe('0.0000001 USDC')
    expect(formatStatementAmount(undefined)).toBe('—')
  })
})

describe('wrapPdfText', () => {
  it('delegates to jsPDF wrapping so long tokens do not overflow', () => {
    const text = 'A'.repeat(180)
    const doc = {
      splitTextToSize: vi.fn((value: string) => approximateWrap(value, 40)),
    } as unknown as Parameters<typeof wrapPdfText>[0]

    const lines = wrapPdfText(doc, text, 40)

    expect(doc.splitTextToSize).toHaveBeenCalledWith(text, 40)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join('')).toBe(text)
  })
})

describe('buildVaultStatement', () => {
  it('renders terms, milestones, transactions, UTC dates, explorer URL and footer', () => {
    const { doc, textCalls } = createPdfMock()
    const vault = makeVault()
    const transactions = vault.transactions

    buildVaultStatement(doc, vault, transactions, {
      generatedAt: '2026-12-23T01:45:00.000Z',
      network: 'PUBLIC',
    })

    const rendered = allTextCalls(textCalls)
    const joined = rendered.join('\n')

    expect(joined).toContain(vault.name)
    expect(joined).toContain(vault.id)
    expect(joined).toContain('1,234.1234567 USDC')
    expect(joined).toContain('Generated: 2026-12-23 01:45:00 UTC')
    expect(joined).toContain('2026-02-01 12:00:00 UTC')
    expect(joined).toContain('2026-02-02 12:00:00 UTC')
    for (const milestone of vault.milestones) {
      expect(joined).toContain(milestone.title)
    }
    expect(rendered.join('')).toContain(`https://stellar.expert/explorer/public/tx/${VALID_HASH}`)
    expect(joined).toContain('informational purposes only')
    expect(doc.save).not.toHaveBeenCalled()
  })

  it('wraps long vault names and hashes instead of passing overflowing lines', () => {
    const { doc, textCalls } = createPdfMock()
    const longName = 'Very long vault name '.repeat(20).trim()
    const vault = makeVault({
      name: longName,
      transactions: [
        {
          id: 't-long',
          type: 'create',
          hash: 'b'.repeat(120),
          timestamp: '2026-01-02T03:04:06.000Z',
          rawAmount: '1.0000001',
          amount: 1.0000001,
        },
      ],
    })

    buildVaultStatement(doc, vault, vault.transactions)

    expect(doc.splitTextToSize).toHaveBeenCalled()
    const rendered = allTextCalls(textCalls)
    // The full long name cannot fit in one line.
    expect(rendered).not.toContain(longName)
    // Hash is split across multiple rendered lines.
    expect(rendered.some((line) => line.includes('bbbb'))).toBe(true)
    expect(rendered.some((line) => line.length > 0 && line.length <= 120)).toBe(true)
  })

  it('adds pages for 60 transactions and repeats table headers on continuation pages', () => {
    const { doc, state, textCalls } = createPdfMock()
    const transactions: VaultTransaction[] = Array.from({ length: 60 }, (_, index) => ({
      id: `tx-${index}`,
      type: 'release',
      hash: `${String(index).padStart(4, '0')}${'c'.repeat(60)}`,
      timestamp: '2026-03-01T10:00:00.000Z',
      rawAmount: '10.1234567',
      amount: 10.1234567,
    }))
    const vault = makeVault({ transactions })

    buildVaultStatement(doc, vault, transactions, {
      generatedAt: '2026-12-23T01:45:00.000Z',
    })

    expect(doc.addPage).toHaveBeenCalled()
    expect(doc.getNumberOfPages()).toBeGreaterThan(1)

    const transactionHeaderCalls = textCalls.filter((call) => call.text === 'TYPE')
    expect(transactionHeaderCalls.length).toBe(doc.getNumberOfPages())

    const footerCalls = textCalls.filter((call) =>
      call.text.includes('informational purposes only'),
    )
    expect(footerCalls.length).toBe(doc.getNumberOfPages())
    expect(state.pages).toBeGreaterThan(1)
  })

  it('renders empty-state messages when there are no milestones or transactions', () => {
    const { doc, textCalls } = createPdfMock()
    const vault = makeVault({ milestones: [], transactions: [] })

    buildVaultStatement(doc, vault, [])

    const rendered = allTextCalls(textCalls)
    expect(rendered).toContain('No milestones recorded.')
    expect(rendered).toContain('No transactions recorded.')
  })
})
