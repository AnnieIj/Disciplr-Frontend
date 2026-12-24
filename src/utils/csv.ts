import type { ValidationTask } from '../Zustand/Store';

export type AnalyticsRow = {
  name: string;
  success: number;
  failed: number;
  capital: number;
  milestones: number;
};

/** Transaction row shape consumed by the transactions CSV export. */
export type Transaction = {
  id: string;
  type: string;
  vault: string;
  amount: number | string;
  fee?: number | string | null;
  status: string;
  timestamp: Date | string;
  hash: string;
  block?: number | null;
  from?: string | null;
  to?: string | null;
  memo?: string | null;
};

const TASK_HEADERS: string[] = ['ID', 'Status', 'Vault Name', 'Owner', 'Amount', 'Deadline', 'Milestone', 'Notes'];
const TX_HEADERS: string[] = ['ID', 'Type', 'Vault', 'Amount (USDC)', 'Fee (USDC)', 'Status', 'Timestamp', 'Hash', 'Block', 'From', 'To', 'Memo'];
const TX_EXPLORER_HEADER = 'Explorer URL';
const ANALYTICS_HEADERS: string[] = ['Period', 'Success %', 'Failed %', 'Capital (USDC)', 'Milestones'];

/** Number of decimal places used for transaction amount/fee cells. */
export const TRANSACTION_AMOUNT_DECIMALS = 7;

/** Safe placeholder for amount/fee cells that are not finite numbers after normalization. */
export const NON_FINITE_NUMERIC_PLACEHOLDER = '';

/** Placeholder for optional cells (fee, block) the data source did not provide. */
export const MISSING_VALUE_PLACEHOLDER = '\u2014';

/**
 * Normalizes a numeric CSV cell to a canonical dot-decimal, ungrouped string.
 * Non-finite values (NaN, ±Infinity) and unparseable input resolve to
 * {@link NON_FINITE_NUMERIC_PLACEHOLDER}. Call this before {@link escapeCell}.
 */
export function normalizeNumericCell(value: number | string): string {
  let n: number;
  if (typeof value === 'number') {
    n = value;
  } else if (typeof value === 'string') {
    const stripped = value.replace(/,/g, '').trim();
    if (stripped.length === 0) return NON_FINITE_NUMERIC_PLACEHOLDER;
    n = Number(stripped);
  } else {
    return NON_FINITE_NUMERIC_PLACEHOLDER;
  }

  if (!Number.isFinite(n)) {
    return NON_FINITE_NUMERIC_PLACEHOLDER;
  }

  return new Intl.NumberFormat('en-US', {
    useGrouping: false,
    maximumSignificantDigits: 21,
  }).format(n);
}

export function escapeCell(value: string): string {
  if (value.length > 0 && /^[=+\-@\t\r]/.test(value)) {
    value = `'${value}`;
  }
  if (value.includes('"') || value.includes(',') || value.includes('\n') || value.includes('\r')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function taskToRow(task: ValidationTask): string {
  const cells: string[] = [
    String(task.id),
    String(task.status),
    String(task.vaultName),
    String(task.owner),
    String(task.amount),
    String(task.deadline),
    String(task.milestone),
    task.notes == null ? '' : String(task.notes),
  ];
  return cells.map(escapeCell).join(',');
}

function analyticsRowToRow(row: AnalyticsRow): string {
  const cells: string[] = [
    row.name,
    String(row.success),
    String(row.failed),
    String(row.capital),
    String(row.milestones),
  ];
  return cells.map(escapeCell).join(',');
}

/**
 * Formats a transaction amount/fee to a fixed number of decimals before
 * passing it through {@link normalizeNumericCell}. Non-finite or unparseable
 * input resolves to {@link NON_FINITE_NUMERIC_PLACEHOLDER}.
 */
function formatTransactionAmount(value: number | string): string {
  const raw = typeof value === 'string' ? value.replace(/,/g, '').trim() : value;
  if (raw === '' || raw == null) return NON_FINITE_NUMERIC_PLACEHOLDER;
  const n = Number(raw);
  if (!Number.isFinite(n)) return NON_FINITE_NUMERIC_PLACEHOLDER;
  return normalizeNumericCell(n.toFixed(TRANSACTION_AMOUNT_DECIMALS));
}

/** Options for mapping a transaction into CSV cells. */
export type TransactionCsvRowOptions = {
  /** Optional builder that turns a transaction hash into an explorer URL. */
  explorerUrl?: (hash: string) => string | null | undefined;
};

/**
 * Maps a transaction-like object into the canonical transactions CSV cell
 * array (already escaped). Amounts and fees keep 7-decimal precision and pass
 * through {@link normalizeNumericCell}; missing fee/block use the em-dash
 * placeholder.
 */
export function toTransactionCsvRow(
  tx: Transaction,
  options: TransactionCsvRowOptions = {},
): string[] {
  const feeCell: string =
    tx.fee == null ? MISSING_VALUE_PLACEHOLDER : formatTransactionAmount(tx.fee);
  const blockCell: string = tx.block == null ? MISSING_VALUE_PLACEHOLDER : String(tx.block);
  const timestampCell: string =
    tx.timestamp instanceof Date ? tx.timestamp.toISOString() : String(tx.timestamp);
  const cells: string[] = [
    tx.id,
    tx.type,
    tx.vault,
    formatTransactionAmount(tx.amount),
    feeCell,
    tx.status,
    timestampCell,
    tx.hash,
    blockCell,
    tx.from ?? '',
    tx.to ?? '',
    tx.memo ?? '',
  ];
  if (options.explorerUrl) {
    cells.push(options.explorerUrl(tx.hash) ?? '');
  }
  return cells.map(escapeCell);
}

function txToRow(tx: Transaction): string {
  return toTransactionCsvRow(tx).join(',');
}

/**
 * Restricts a filename segment (e.g. a vault ID) to `[A-Za-z0-9_-]`.
 * Any other character is replaced with `-`, and leading/trailing separators
 * are trimmed so the result can never escape the intended filename.
 */
export function sanitizeFilenameSegment(value: string): string {
  return String(value ?? '')
    .replace(/[^A-Za-z0-9_-]/g, '')
    .replace(/^-+|-+$/g, '');
}

function formatDateStamp(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/**
 * Builds the download filename for a vault's transaction export:
 * `vault-<sanitised-id>-transactions-<YYYYMMDD>.csv`.
 */
export function buildVaultTransactionsFilename(vaultId: string, date: Date = new Date()): string {
  return `vault-${sanitizeFilenameSegment(vaultId)}-transactions-${formatDateStamp(date)}.csv`;
}

/** Options for {@link exportTransactionsCsv}. */
export type ExportTransactionsCsvOptions = TransactionCsvRowOptions & {
  /** Download seam; defaults to {@link downloadCsv}. Tests inject a spy here. */
  download?: (csv: string, filename: string) => void;
};

/**
 * Builds the transactions CSV for the given rows and triggers a download.
 * Returns the generated CSV string so callers can reuse or test it.
 */
export function exportTransactionsCsv(
  rows: Transaction[],
  filename: string,
  optionsOrDownloader: ExportTransactionsCsvOptions | ((csv: string, filename: string) => void) = {},
): string {
  const options: ExportTransactionsCsvOptions =
    typeof optionsOrDownloader === 'function'
      ? { download: optionsOrDownloader }
      : optionsOrDownloader;
  const headerRow = options.explorerUrl
    ? [...TX_HEADERS, TX_EXPLORER_HEADER].join(',')
    : TX_HEADERS.join(',');
  const body = rows.map((tx) => toTransactionCsvRow(tx, options).join(','));
  const csv = body.length === 0 ? headerRow : [headerRow, ...body].join('\r\n');
  (options.download ?? downloadCsv)(csv, filename);
  return csv;
}

export function toCsv(tasks: ValidationTask[]): string;
export function toCsv(txs: Transaction[], type: 'transactions'): string;
export function toCsv(rows: AnalyticsRow[], type: 'analytics'): string;
export function toCsv(
  data: ValidationTask[] | Transaction[] | AnalyticsRow[],
  type?: 'transactions' | 'analytics',
): string {
  if (type === 'analytics') {
    const headerRow = ANALYTICS_HEADERS.join(',');
    const rowsIn = data as AnalyticsRow[];
    if (rowsIn.length === 0) return headerRow;
    const rows = rowsIn.map((r) => analyticsRowToRow(r));
    return [headerRow, ...rows].join('\r\n');
  } else if (type === 'transactions') {
    const headerRow = TX_HEADERS.join(',');
    const txs = data as Transaction[];
    if (txs.length === 0) return headerRow;
    const rows = txs.map((t) => txToRow(t));
    return [headerRow, ...rows].join('\r\n');
  } else {
    const headerRow = TASK_HEADERS.join(',');
    const tasks = data as ValidationTask[];
    if (tasks.length === 0) return headerRow;
    const rows = tasks.map((t) => taskToRow(t));
    return [headerRow, ...rows].join('\r\n');
  }
}

export function downloadCsv(csv: string, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  if (typeof URL.createObjectURL !== 'function') return;
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
