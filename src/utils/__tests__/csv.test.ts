import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ValidationTask } from '../../Zustand/Store';
import type { VaultActivityRecord } from '../../services/vaultService';
import {
  NON_FINITE_NUMERIC_PLACEHOLDER,
  buildVaultTransactionsFilename,
  downloadCsv,
  exportTransactionsCsv,
  normalizeNumericCell,
  sanitizeFilenameSegment,
  toCsv,
} from '../csv';

const baseTask = (overrides: Partial<ValidationTask> = {}): ValidationTask => ({
  id: 'v-001',
  vaultName: 'Alpha Vault',
  owner: 'GOWNER...ALPHA',
  amount: '1,000 USDC',
  deadline: '2026-01-01',
  status: 'approved',
  milestone: 'Launch',
  ...overrides,
});

describe('toCsv', () => {
  const HEADER = 'ID,Status,Vault Name,Owner,Amount,Deadline,Milestone,Notes';

  it('returns just the header row for an empty array', () => {
    expect(toCsv([])).toBe(HEADER);
  });

  it('produces a single data row with no special characters', () => {
    const task = baseTask();
    const result = toCsv([task]);
    const lines = result.split('\r\n');
    expect(lines[0]).toBe(HEADER);
    expect(lines[1]).toBe("v-001,approved,Alpha Vault,GOWNER...ALPHA,\"1,000 USDC\",2026-01-01,Launch,");
    expect(lines).toHaveLength(2);
  });

  it('escapes commas by wrapping the field in double quotes', () => {
    const task = baseTask({ vaultName: 'Alpha, Vault & Co.' });
    const result = toCsv([task]);
    expect(result).toContain('"Alpha, Vault & Co."');
  });

  it('escapes double quotes by doubling them', () => {
    const task = baseTask({ vaultName: 'Alpha "Main" Vault' });
    const result = toCsv([task]);
    expect(result).toContain('"Alpha ""Main"" Vault"');
  });

  it('escapes newlines by wrapping the field in double quotes', () => {
    const task = baseTask({ notes: 'Line one\nLine two' });
    const result = toCsv([task]);
    expect(result).toContain('"Line one\nLine two"');
  });

  it('escapes carriage returns by wrapping the field in double quotes', () => {
    const task = baseTask({ notes: 'Line one\r\nLine two' });
    const result = toCsv([task]);
    expect(result).toContain('"Line one\r\nLine two"');
  });

  it('handles fields with mixed special characters', () => {
    const task = baseTask({
      vaultName: 'Test, Co.',
      notes: 'He said "hello"\nNext line',
    });
    const result = toCsv([task]);
    expect(result).toContain('"Test, Co."');
    expect(result).toContain('"He said ""hello""\nNext line"');
  });

  it('handles undefined notes as empty string', () => {
    const task = baseTask({ notes: undefined });
    const result = toCsv([task]);
    const lines = result.split('\r\n');
    const cells = lines[1].split(',');
    expect(cells[cells.length - 1]).toBe('');
  });

  it('handles multiple rows', () => {
    const tasks = [
      baseTask({ id: 'v-001', vaultName: 'Alpha' }),
      baseTask({ id: 'v-002', vaultName: 'Beta' }),
    ];
    const result = toCsv(tasks);
    const lines = result.split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain('v-001');
    expect(lines[2]).toContain('v-002');
  });

  it('preserves Unicode in vault names', () => {
    const task = baseTask({ vaultName: 'Café & réservé' });
    const result = toCsv([task]);
    expect(result).toContain('Café & réservé');
  });

  it('preserves Unicode in notes', () => {
    const task = baseTask({ notes: '验证通过 ✓' });
    const result = toCsv([task]);
    expect(result).toContain('验证通过 ✓');
  });

  it('separates rows with CRLF', () => {
    const tasks = [
      baseTask({ id: 'v-001' }),
      baseTask({ id: 'v-002' }),
    ];
    const result = toCsv(tasks);
    const parts = result.split('\r\n');
    expect(parts).toHaveLength(3);
    expect(parts[0]).toBe(HEADER);
    expect(parts[1]).toContain('v-001');
    expect(parts[2]).toContain('v-002');
  });

  it('preserves the stable header column order', () => {
    const result = toCsv([]);
    expect(result).toBe('ID,Status,Vault Name,Owner,Amount,Deadline,Milestone,Notes');
  });

  it('escapes commas in transactions by wrapping the field in double quotes', () => {
    const tx = {
      id: 'tx-001',
      type: 'create' as const,
      vault: 'Alpha, Vault',
      amount: 100,
      status: 'confirmed' as const,
      timestamp: new Date('2026-01-01T00:00:00.000Z'),
      hash: 'hash123',
      from: 'G1',
      to: 'G2',
      memo: 'Initial, deposit',
    };
    const result = toCsv([tx], 'transactions');
    expect(result).toContain('"Alpha, Vault"');
    expect(result).toContain('"Initial, deposit"');
  });

  describe('CSV injection mitigation', () => {
    it('escapes cells starting with =', () => {
      const task = baseTask({ vaultName: '=cmd' });
      const result = toCsv([task]);
      expect(result).toContain("v-001,approved,'=cmd,");
    });

    it('escapes cells starting with +', () => {
      const task = baseTask({ vaultName: '+1-1' });
      const result = toCsv([task]);
      expect(result).toContain("v-001,approved,'+1-1,");
    });

    it('escapes cells starting with -', () => {
      const task = baseTask({ vaultName: '-1+1' });
      const result = toCsv([task]);
      expect(result).toContain("v-001,approved,'-1+1,");
    });

    it('escapes cells starting with @', () => {
      const task = baseTask({ vaultName: '@SUM' });
      const result = toCsv([task]);
      expect(result).toContain("v-001,approved,'@SUM,");
    });

    it('escapes cells starting with tab', () => {
      const task = baseTask({ vaultName: '\tcmd' });
      const result = toCsv([task]);
      expect(result).toContain("v-001,approved,'\tcmd,");
    });

    it('escapes cells starting with CR', () => {
      const task = baseTask({ vaultName: '\rcmd' });
      const result = toCsv([task]);
      // Should prepend ' and since it has a CR, also escape and quote it
      expect(result).toContain('v-001,approved,"\'\rcmd",');
    });

    it('does not escape benign positive numbers', () => {
      const task = baseTask({ vaultName: '123' });
      const result = toCsv([task]);
      expect(result).toContain('v-001,approved,123,');
    });

    it('does not escape empty cells or cells starting with normal characters', () => {
      const task = baseTask({ vaultName: 'Alpha Vault', notes: '' });
      const result = toCsv([task]);
      expect(result).toContain('v-001,approved,Alpha Vault,GOWNER...ALPHA,"1,000 USDC",2026-01-01,Launch,');
    });
  });
});

const baseTx = (overrides: Partial<VaultActivityRecord> = {}): VaultActivityRecord => ({
  id: 'tx-001',
  type: 'create',
  vault: 'Alpha Vault',
  amount: 100,
  status: 'confirmed',
  timestamp: new Date('2026-01-01T00:00:00.000Z'),
  hash: 'hash123',
  from: 'G1',
  to: 'G2',
  memo: '',
  ...overrides,
});

describe('normalizeNumericCell', () => {
  it('formats finite numbers as dot-decimal without grouping', () => {
    expect(normalizeNumericCell(12500.5)).toBe('12500.5');
    expect(normalizeNumericCell(0.00012)).toBe('0.00012');
    expect(normalizeNumericCell(0)).toBe('0');
  });

  it('strips locale grouping commas from string input', () => {
    expect(normalizeNumericCell('1,234.56')).toBe('1234.56');
    expect(normalizeNumericCell('12,345,678.9')).toBe('12345678.9');
  });

  it('replaces non-finite numbers with the safe placeholder', () => {
    expect(normalizeNumericCell(NaN)).toBe(NON_FINITE_NUMERIC_PLACEHOLDER);
    expect(normalizeNumericCell(Infinity)).toBe(NON_FINITE_NUMERIC_PLACEHOLDER);
    expect(normalizeNumericCell(-Infinity)).toBe(NON_FINITE_NUMERIC_PLACEHOLDER);
  });

  it('replaces unparseable strings with the safe placeholder', () => {
    expect(normalizeNumericCell('not-a-number')).toBe(NON_FINITE_NUMERIC_PLACEHOLDER);
    expect(normalizeNumericCell('')).toBe(NON_FINITE_NUMERIC_PLACEHOLDER);
    expect(normalizeNumericCell('   ')).toBe(NON_FINITE_NUMERIC_PLACEHOLDER);
    expect(normalizeNumericCell(null as unknown as string)).toBe(NON_FINITE_NUMERIC_PLACEHOLDER);
  });

  it('formats very large numbers without scientific notation', () => {
    expect(normalizeNumericCell(1e21)).toBe('1000000000000000000000');
  });

  it('preserves negative finite numbers', () => {
    expect(normalizeNumericCell(-42.5)).toBe('-42.5');
  });
});

describe('toCsv transaction numeric normalization', () => {
  const TX_HEADER =
    'ID,Type,Vault,Amount (USDC),Fee (USDC),Status,Timestamp,Hash,Block,From,To,Memo';

  it('normalizes amount and fee before formula escaping', () => {
    const tx = baseTx({ amount: 12500.5, fee: 0.00012 });
    const result = toCsv([tx], 'transactions');
    const lines = result.split('\r\n');
    expect(lines[0]).toBe(TX_HEADER);
    expect(lines[1]).toContain(',12500.5,0.00012,');
  });

  it('renders em dash placeholders when fee and block are absent', () => {
    const tx = baseTx({ fee: undefined, block: undefined });
    const result = toCsv([tx], 'transactions');
    const lines = result.split('\r\n');
    expect(lines[0]).toBe(TX_HEADER);
    expect(lines[1]).toContain('tx-001,create,Alpha Vault,100,—,confirmed,2026-01-01T00:00:00.000Z,hash123,—,G1,G2,');
  });

  it('renders em dash placeholder when only fee is absent', () => {
    const tx = baseTx({ fee: undefined });
    const result = toCsv([tx], 'transactions');
    expect(result).toContain(',100,—,confirmed,');
  });

  it('replaces NaN amount and Infinity fee with the safe placeholder', () => {
    const tx = baseTx({ amount: NaN, fee: Infinity });
    const result = toCsv([tx], 'transactions');
    expect(result).toContain(
      `tx-001,create,Alpha Vault,,,confirmed,2026-01-01T00:00:00.000Z,hash123,—,G1,G2,`,
    );
  });

  it('escapes normalized negative amounts that start with minus', () => {
    const tx = baseTx({ amount: -100, fee: 0 });
    const result = toCsv([tx], 'transactions');
    expect(result).toContain("tx-001,create,Alpha Vault,'-100,0,");
  });

  it('parses grouped string amounts at runtime before escaping', () => {
    const tx = baseTx({ amount: '1,234.56' as unknown as number, fee: 0.0001 });
    const result = toCsv([tx], 'transactions');
    expect(result).toContain(',1234.56,0.0001,');
    expect(result).not.toContain('"1,234.56"');
  });

  it('does not treat formula-like string amounts as injectable after normalization', () => {
    const tx = baseTx({ amount: '=1+1' as unknown as number, fee: '+100' as unknown as number });
    const result = toCsv([tx], 'transactions');
    expect(result).toContain('tx-001,create,Alpha Vault,,100,');
    expect(result).not.toContain("'=1+1");
    expect(result).not.toContain("'+100");
  });

  it('does not alter text-cell escaping for validation task amounts', () => {
    const task = baseTask({ amount: '1,000 USDC' });
    const result = toCsv([task]);
    expect(result).toContain('"1,000 USDC"');
  });
});

describe('downloadCsv', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is a no-op when URL is undefined', () => {
    const createElement = vi.fn();
    const appendChild = vi.fn();
    const removeChild = vi.fn();

    vi.stubGlobal('document', {
      createElement,
      body: { appendChild, removeChild },
    } as unknown as Document);
    vi.stubGlobal('URL', undefined as unknown as typeof URL);

    expect(() => downloadCsv('a,b', 'test.csv')).not.toThrow();
    expect(createElement).not.toHaveBeenCalled();
    expect(appendChild).not.toHaveBeenCalled();
    expect(removeChild).not.toHaveBeenCalled();
  });

  it('creates an anchor, wires the blob url, and cleans up in order', () => {
    const lifecycle: string[] = [];
    const anchor = {
      click: vi.fn(() => lifecycle.push('click')),
      setAttribute: vi.fn(),
      style: {},
    } as unknown as HTMLAnchorElement;

    const createElement = vi.fn(() => anchor);
    const appendChild = vi.fn((node: Node) => {
      lifecycle.push('appendChild');
      return node;
    });
    const removeChild = vi.fn((node: Node) => {
      lifecycle.push('removeChild');
      return node;
    });

    vi.stubGlobal('document', {
      createElement,
      body: { appendChild, removeChild },
    } as unknown as Document);

    const createObjectURL = vi.fn(() => {
      lifecycle.push('createObjectURL');
      return 'blob:mock';
    });
    const revokeObjectURL = vi.fn(() => {
      lifecycle.push('revokeObjectURL');
    });

    vi.stubGlobal('URL', {
      createObjectURL,
      revokeObjectURL,
    } as unknown as typeof URL);

    downloadCsv('a,b,c', 'test.csv');

    expect(createElement).toHaveBeenCalledWith('a');
    expect(anchor.setAttribute).toHaveBeenCalledWith('href', 'blob:mock');
    expect(anchor.setAttribute).toHaveBeenCalledWith('download', 'test.csv');
    expect(appendChild).toHaveBeenCalledWith(anchor);
    expect(anchor.click).toHaveBeenCalledTimes(1);
    expect(removeChild).toHaveBeenCalledWith(anchor);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock');
    expect(lifecycle).toEqual([
      'createObjectURL',
      'appendChild',
      'click',
      'removeChild',
      'revokeObjectURL',
    ]);
  });

  it('prepends a UTF-8 BOM to the exported blob', () => {
    const createElement = vi.fn(() => ({ setAttribute: vi.fn(), style: {}, click: vi.fn() }));
    vi.stubGlobal('document', { createElement, body: { appendChild: vi.fn(), removeChild: vi.fn() } });
    vi.stubGlobal('URL', { createObjectURL: vi.fn(), revokeObjectURL: vi.fn() });

    const originalBlob = global.Blob;
    const blobMock = vi.fn();
    global.Blob = blobMock as unknown as typeof Blob;

    downloadCsv('a,b,c', 'test.csv');

    expect(blobMock).toHaveBeenCalledWith(['\uFEFFa,b,c'], { type: 'text/csv;charset=utf-8;' });

    global.Blob = originalBlob;
  });
});

describe('sanitizeFilenameSegment', () => {
  it('strips path traversal characters', () => {
    expect(sanitizeFilenameSegment('../x')).toBe('x');
  });

  it('keeps only alphanumerics, underscores and hyphens', () => {
    expect(sanitizeFilenameSegment('vault_01-ABC')).toBe('vault_01-ABC');
    expect(sanitizeFilenameSegment('a b/c\\d:e*f?g')).toBe('abcdefg');
  });

  it('returns an empty string for input with no safe characters', () => {
    expect(sanitizeFilenameSegment('../..')).toBe('');
  });
});

describe('buildVaultTransactionsFilename', () => {
  it('builds the vault transactions filename with a YYYYMMDD date', () => {
    const date = new Date('2026-03-04T12:00:00.000Z');
    expect(buildVaultTransactionsFilename('vault-123', date)).toBe(
      'vault-vault-123-transactions-20260304.csv',
    );
  });

  it('sanitises a traversal-style vault id', () => {
    const date = new Date('2026-03-04T12:00:00.000Z');
    expect(buildVaultTransactionsFilename('../x', date)).toBe('vault-x-transactions-20260304.csv');
  });
});

describe('exportTransactionsCsv', () => {
  it('calls downloadCsv once with the transactions CSV and filename', () => {
    const downloadSpy = vi.fn();
    const rows = [
      baseTx({ id: 'tx-001', amount: 1.5, fee: 0.25 }),
      baseTx({ id: 'tx-002', amount: 2.5, fee: 0.5 }),
    ];

    exportTransactionsCsv(rows, 'vault-abc-transactions-20260304.csv', downloadSpy);

    expect(downloadSpy).toHaveBeenCalledTimes(1);
    const [csv, filename] = downloadSpy.mock.calls[0];
    expect(filename).toBe('vault-abc-transactions-20260304.csv');
    expect(csv).toBe(toCsv(rows, 'transactions'));
    expect(csv.split('\r\n')).toHaveLength(3);
  });

  it('escapes a memo beginning with = with a leading apostrophe', () => {
    const downloadSpy = vi.fn();
    const rows = [baseTx({ memo: '=HYPERLINK("http://evil")' })];

    exportTransactionsCsv(rows, 'vault-abc-transactions-20260304.csv', downloadSpy);

    const [csv] = downloadSpy.mock.calls[0];
    expect(csv).toContain('"\'=HYPERLINK(""http://evil"")"');
  });

  it('formats amounts and fees to 7 decimals through normalizeNumericCell', () => {
    const downloadSpy = vi.fn();
    const rows = [baseTx({ amount: 1.23456789, fee: 0.00000012 })];

    exportTransactionsCsv(rows, 'vault-abc-transactions-20260304.csv', downloadSpy);

    const [csv] = downloadSpy.mock.calls[0];
    expect(csv).toContain(',1.2345679,0.0000001,');
  });
});
