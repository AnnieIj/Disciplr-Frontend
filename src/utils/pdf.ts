import type { WalletNetwork } from '../context/WalletContext'
import type { Vault, VaultTransaction } from '../types/vault'
import { getExplorerTxUrl } from './explorer'
import { formatUsdc } from './format'

export type PdfDocument = InstanceType<typeof import('jspdf').default>
export type JsPdfConstructor = typeof import('jspdf').default

export const PDF_COLORS = {
  accent: [0, 195, 137] as const,
  text: [30, 45, 66] as const,
  muted: [100, 110, 130] as const,
  dark: [20, 20, 30] as const,
  footerText: [150, 160, 175] as const,
  tableHeaderFill: [240, 250, 247] as const,
  tableStripeFill: [249, 252, 251] as const,
  footerFill: [245, 248, 250] as const,
} as const

const PAGE_WIDTH = 210
const DEFAULT_MARGIN_X = 14
const DEFAULT_TOP_MARGIN = 18
const DEFAULT_BOTTOM_LIMIT = 270
const DEFAULT_HEADER_HEIGHT = 9
const DEFAULT_CELL_PADDING = 2
const DEFAULT_LINE_HEIGHT = 4
const DEFAULT_FONT_SIZE = 8.5
const STATEMENT_FOOTER =
  'This statement is generated from Disciplr vault data and is provided for informational purposes only.'

const TX_LABELS: Record<string, string> = {
  create: 'Vault Created',
  validate: 'Milestone Validated',
  release: 'Funds Released',
  redirect: 'Funds Redirected',
  unknown: 'Unknown Transaction',
}

/**
 * Lazily loads jsPDF. Keeping the dynamic import inside this helper means the
 * vendor-jspdf chunk is only fetched when a user explicitly exports a PDF.
 */
export async function loadJsPdf(
  cached?: JsPdfConstructor | null,
): Promise<JsPdfConstructor> {
  if (cached) return cached
  const mod = await import('jspdf')
  const ctor = mod?.default ?? (mod as unknown as JsPdfConstructor)
  if (!ctor) {
    throw new Error('jsPDF module did not expose a constructor')
  }
  return ctor
}

/** Draws the shared brand bar at the top of a PDF page. */
export function drawBrandHeader(
  doc: PdfDocument,
  title: string,
  subtitle?: string,
): void {
  doc.setFillColor(...PDF_COLORS.accent)
  doc.rect(0, 0, PAGE_WIDTH, 28, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(20)
  doc.setFont('helvetica', 'bold')
  doc.text(title, 14, 18)
  if (subtitle !== undefined) {
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.text(subtitle, 14, 24)
  }
}

/** Draws a section heading using the shared report typography. */
export function drawSectionTitle(
  doc: PdfDocument,
  title: string,
  x: number,
  y: number,
): void {
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...PDF_COLORS.text)
  doc.text(title, x, y)
}

export interface PdfFooterOptions {
  top?: number
  alignRight?: boolean
}

/** Draws the shared footer band. */
export function drawFooter(
  doc: PdfDocument,
  leftText: string,
  rightText?: string,
  options: PdfFooterOptions = {},
): void {
  const top = options.top ?? 278
  doc.setFillColor(...PDF_COLORS.footerFill)
  doc.rect(0, top, PAGE_WIDTH, 20, 'F')
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...PDF_COLORS.footerText)
  doc.text(leftText, 14, top + 10)
  if (rightText) {
    if (options.alignRight) {
      doc.text(rightText, 196, top + 10, { align: 'right' })
    } else {
      doc.text(rightText, 185, top + 10)
    }
  }
}

/** Splits text to fit a width using jsPDF's wrapping (including long tokens). */
export function wrapPdfText(
  doc: PdfDocument,
  text: string,
  maxWidth: number,
): string[] {
  const value = text ?? ''
  if (!value) return ['']
  const lines = doc.splitTextToSize(value, maxWidth) as string[] | string
  return Array.isArray(lines) ? lines : [String(lines)]
}

export interface PdfTableColumn {
  header: string
  width: number
}

export interface PdfTableOptions {
  columns: readonly PdfTableColumn[]
  rows: readonly (readonly string[])[]
  startY: number
  marginX?: number
  topMargin?: number
  bottomLimit?: number
  headerHeight?: number
  cellPadding?: number
  lineHeight?: number
  fontSize?: number
  stripe?: boolean
  emptyMessage?: string
}

/**
 * Draws a wrapped table and adds pages as needed. Table headers repeat at the
 * top of every continuation page.
 */
export function drawPdfTable(doc: PdfDocument, options: PdfTableOptions): number {
  const marginX = options.marginX ?? DEFAULT_MARGIN_X
  const topMargin = options.topMargin ?? DEFAULT_TOP_MARGIN
  const bottomLimit = options.bottomLimit ?? DEFAULT_BOTTOM_LIMIT
  const headerHeight = options.headerHeight ?? DEFAULT_HEADER_HEIGHT
  const padding = options.cellPadding ?? DEFAULT_CELL_PADDING
  const lineHeight = options.lineHeight ?? DEFAULT_LINE_HEIGHT
  const fontSize = options.fontSize ?? DEFAULT_FONT_SIZE
  const totalWidth = options.columns.reduce((sum, column) => sum + column.width, 0)
  let y = options.startY

  const drawHeader = (atY: number) => {
    doc.setFillColor(...PDF_COLORS.tableHeaderFill)
    doc.rect(marginX, atY, totalWidth, headerHeight, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...PDF_COLORS.accent)
    let x = marginX
    for (const column of options.columns) {
      doc.text(column.header.toUpperCase(), x + padding, atY + headerHeight - 2.5)
      x += column.width
    }
  }

  if (options.rows.length === 0) {
    if (options.emptyMessage) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(fontSize)
      doc.setTextColor(...PDF_COLORS.muted)
      doc.text(options.emptyMessage, marginX, y + 4)
      return y + 8
    }
    return y
  }

  drawHeader(y)
  y += headerHeight

  for (let rowIndex = 0; rowIndex < options.rows.length; rowIndex++) {
    const row = options.rows[rowIndex]
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(fontSize)

    const cellLines = options.columns.map((column, columnIndex) =>
      wrapPdfText(
        doc,
        row[columnIndex] ?? '',
        Math.max(4, column.width - padding * 2),
      ),
    )
    const maxLines = Math.max(1, ...cellLines.map((lines) => lines.length))
    const rowHeight = Math.max(7, maxLines * lineHeight + padding * 2)

    if (y + rowHeight > bottomLimit) {
      doc.addPage()
      y = topMargin
      drawHeader(y)
      y += headerHeight
    }

    if (options.stripe && rowIndex % 2 === 0) {
      doc.setFillColor(...PDF_COLORS.tableStripeFill)
      doc.rect(marginX, y, totalWidth, rowHeight, 'F')
    }

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(fontSize)
    doc.setTextColor(...PDF_COLORS.text)
    let x = marginX
    cellLines.forEach((lines, columnIndex) => {
      lines.forEach((line, lineIndex) => {
        doc.text(
          line,
          x + padding,
          y + padding + fontSize * 0.35 + lineIndex * lineHeight,
        )
      })
      x += options.columns[columnIndex].width
    })
    y += rowHeight
  }

  return y
}

const pad2 = (value: number): string => String(value).padStart(2, '0')

/** Formats a date in UTC, stable across locales and host time zones. */
export function formatUtcTimestamp(
  value: string | number | Date | null | undefined,
): string {
  if (value === undefined || value === null || value === '') return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (!Number.isFinite(date.getTime())) return '—'
  return (
    `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())} ` +
    `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())} UTC`
  )
}

/** Formats a USDC amount with full exact precision (up to 7 decimals). */
export function formatStatementAmount(
  value: string | number | bigint | null | undefined,
  currency = 'USDC',
): string {
  if (value === undefined || value === null) return '—'
  try {
    return `${formatUsdc(value, { exact: true })} ${currency}`
  } catch {
    return '—'
  }
}

function formatStatus(status: string): string {
  if (!status) return '—'
  return status.replace(/_/g, ' ')
}

export interface VaultStatementOptions {
  generatedAt?: Date | string | number
  network?: WalletNetwork | null
}

/**
 * Renders a deterministic A4 vault statement into an existing jsPDF document.
 * It does not save the file, which keeps it pure and easy to test.
 */
export function buildVaultStatement(
  doc: PdfDocument,
  vault: Vault,
  transactions: VaultTransaction[] = vault.transactions,
  options: VaultStatementOptions = {},
): void {
  const generatedAt = options.generatedAt ?? new Date()
  const currency = vault.currency || 'USDC'
  const network = options.network ?? null

  drawBrandHeader(
    doc,
    'Disciplr Vault Statement',
    `Generated: ${formatUtcTimestamp(generatedAt)}`,
  )

  let y = 40
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.setTextColor(...PDF_COLORS.text)
  for (const line of wrapPdfText(doc, vault.name || 'Untitled vault', 182)) {
    doc.text(line, 14, y)
    y += 7
  }

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...PDF_COLORS.muted)
  for (const line of wrapPdfText(doc, `Vault ID: ${vault.id}`, 182)) {
    doc.text(line, 14, y)
    y += 5
  }
  y += 4

  const startSection = (title: string): void => {
    if (y + 20 > DEFAULT_BOTTOM_LIMIT) {
      doc.addPage()
      y = DEFAULT_TOP_MARGIN
    }
    drawSectionTitle(doc, title, 14, y)
    y += 5
  }

  startSection('Terms')
  y = drawPdfTable(doc, {
    startY: y,
    columns: [
      { header: 'Term', width: 46 },
      { header: 'Details', width: 136 },
    ],
    rows: [
      ['Vault ID', vault.id],
      ['Status', formatStatus(vault.status)],
      ['Amount', formatStatementAmount(vault.rawAmount ?? vault.amount, currency)],
      ['Created (UTC)', formatUtcTimestamp(vault.createdAt)],
      ['Deadline (UTC)', formatUtcTimestamp(vault.deadline)],
      ['Creator', vault.creatorAddress || '—'],
      ['Verifier', vault.verifierAddress || '—'],
      ['Success destination', vault.successAddress || '—'],
      ['Failure destination', vault.failureAddress || '—'],
      ['Contract', vault.contractAddress || '—'],
    ],
    stripe: true,
  })
  y += 10

  startSection('Milestones')
  y = drawPdfTable(doc, {
    startY: y,
    columns: [
      { header: 'Milestone', width: 62 },
      { header: 'Status', width: 22 },
      { header: 'Due (UTC)', width: 49 },
      { header: 'Validated (UTC)', width: 49 },
    ],
    rows: vault.milestones.map((milestone) => [
      milestone.title || '—',
      formatStatus(milestone.status),
      formatUtcTimestamp(milestone.dueDate),
      milestone.validatedAt ? formatUtcTimestamp(milestone.validatedAt) : '—',
    ]),
    stripe: true,
    emptyMessage: 'No milestones recorded.',
  })
  y += 10

  startSection('Transactions')
  drawPdfTable(doc, {
    startY: y,
    columns: [
      { header: 'Type', width: 22 },
      { header: 'Timestamp (UTC)', width: 44 },
      { header: 'Amount', width: 23 },
      { header: 'Hash', width: 41 },
      { header: 'Explorer URL', width: 52 },
    ],
    rows: transactions.map((tx) => {
      const rawAmount = tx.rawAmount ?? tx.amount
      return [
        TX_LABELS[tx.type] ?? tx.type ?? 'Unknown Transaction',
        formatUtcTimestamp(tx.timestamp),
        rawAmount !== undefined && rawAmount !== null
          ? formatStatementAmount(rawAmount, currency)
          : '—',
        tx.hash || '—',
        getExplorerTxUrl(tx.hash, network) || '—',
      ]
    }),
    stripe: true,
    emptyMessage: 'No transactions recorded.',
  })

  const totalPages =
    typeof doc.getNumberOfPages === 'function'
      ? Math.max(1, doc.getNumberOfPages())
      : 1
  for (let page = 1; page <= totalPages; page++) {
    if (typeof doc.setPage === 'function') doc.setPage(page)
    drawFooter(doc, STATEMENT_FOOTER, `Page ${page} of ${totalPages}`, {
      alignRight: true,
    })
  }
  if (typeof doc.setPage === 'function') doc.setPage(1)
}
