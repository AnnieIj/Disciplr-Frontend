/**
 * Unit tests for the scalar validators and lookupVaultSafe in vaultState.ts.
 *
 * Scope: isValidVaultRouteId, lookupVaultSafe, isPlausibleStellarAddress,
 *        isValidTxHash, isFiniteAmount, isPositiveAmount, isValidCurrency.
 *
 * Out of scope: validateVaultResponse, analyzeMilestones,
 *               detectSettlementAnomalies, evalVaultActionAuth.
 */

import { describe, it, expect, vi } from 'vitest';

// vaultState imports services that touch Zustand / env vars.
// Mock them before the module under test is imported so the pure-logic
// validators are exercised without any runtime side effects.
const environment = vi.hoisted(() => ({ api: false, status: 'online', mismatch: false }));
vi.mock('../../services/api', () => ({ isApiEnabled: () => environment.api }));
vi.mock('../../services/connectivity', () => ({
  useConnectivityStore: { getState: () => ({ status: environment.status }) },
}));
vi.mock('../../utils/networkMismatch', () => ({ isNetworkMismatch: () => environment.mismatch }));
vi.mock('../../utils/stellarAddress', () => ({
  isValidStellarAddress: (v: unknown) =>
    typeof v === 'string' && v.length === 56 && /^[GC][A-Z2-7]+$/.test(v),
}));

import {
  evalVaultActionAuth,
  isValidVaultRouteId,
  lookupVaultSafe,
  isPlausibleStellarAddress,
  isValidTxHash,
  isFiniteAmount,
  isPositiveAmount,
  isValidCurrency,
} from '../vaultState';

import type { Vault } from '../../types/vault';

import {
  ACCOUNT_A,
  ACCOUNT_B,
  CONTRACT_ADDRESS,
} from '../../__tests__/fixtures/stellarAddresses';

// ── isValidVaultRouteId ──────────────────────────────────────────────────────��

describe('isValidVaultRouteId', () => {
  it.each([
    ['simple alpha',          'abc'],
    ['digits',                '123'],
    ['underscore and hyphen', 'abc_123-XYZ'],
    ['single char',           'a'],
    ['exactly 64 chars',      'a'.repeat(64)],
  ])('accepts %s', (_label, id) => {
    expect(isValidVaultRouteId(id)).toBe(true);
  });

  it.each([
    ['empty string',       ''],
    ['65 chars',           'a'.repeat(65)],
    ['space inside',       'a b'],
    ['path traversal',     '../x'],
    ['dot only',           '.'],
    ['at sign',            'abc@def'],
    ['__proto__',          '__proto__'],
    ['constructor',        'constructor'],
    ['prototype',          'prototype'],
    ['hasOwnProperty',     'hasOwnProperty'],
    ['toString',           'toString'],
    ['number input',       42 as unknown as string],
    ['null',               null as unknown as string],
    ['undefined',          undefined as unknown as string],
    ['object',             {} as unknown as string],
  ])('rejects %s', (_label, id) => {
    expect(isValidVaultRouteId(id)).toBe(false);
  });
});

// ── lookupVaultSafe ───────────────────────────────────────────────────────────

describe('lookupVaultSafe', () => {
  const store = { abc: 'value-abc', xyz: 'value-xyz' };

  it('returns the value for a present own key', () => {
    expect(lookupVaultSafe(store, 'abc')).toBe('value-abc');
  });

  it('returns the value for a second own key', () => {
    expect(lookupVaultSafe(store, 'xyz')).toBe('value-xyz');
  });

  it('returns undefined for an absent key', () => {
    expect(lookupVaultSafe(store, 'missing')).toBeUndefined();
  });

  it('returns undefined when id is undefined', () => {
    expect(lookupVaultSafe(store, undefined)).toBeUndefined();
  });

  it.each([
    '__proto__',
    'constructor',
    'prototype',
    'hasOwnProperty',
    'toString',
  ])('returns undefined for prototype key "%s"', (key) => {
    // Even if the caller somehow plants the key, the guard fires first.
    const poisoned = Object.create(null) as Record<string, string>;
    poisoned[key] = 'injected';
    expect(lookupVaultSafe(store, key)).toBeUndefined();
    expect(lookupVaultSafe(poisoned, key)).toBeUndefined();
  });
});

// ── isPlausibleStellarAddress ─────────────────────────────────────────────────

describe('isPlausibleStellarAddress', () => {
  // Build a valid-looking address of an arbitrary length from fixture data.
  // ACCOUNT_A is 56 chars; we slice/pad within the 40-72 range for edge tests.
  const base = ACCOUNT_A; // 56 chars — well within range, starts with G

  it.each([
    ['ACCOUNT_A (56 chars)',         ACCOUNT_A],
    ['ACCOUNT_B (55 chars)',         ACCOUNT_B],
    ['CONTRACT_ADDRESS (C prefix)',  CONTRACT_ADDRESS],
    ['G + 55 base32 chars (56 total)', 'G' + 'A'.repeat(55)],
    ['min length 40',                'G' + 'A'.repeat(39)],
    ['max length 72',                'G' + 'A'.repeat(71)],
  ])('accepts %s', (_label, addr) => {
    expect(isPlausibleStellarAddress(addr)).toBe(true);
  });

  it.each([
    ['39 chars (too short)',   'G' + 'A'.repeat(38)],
    ['73 chars (too long)',    'G' + 'A'.repeat(72)],
    ['lowercase g prefix',    'g' + base.slice(1)],
    ['lowercase body',        'G' + base.slice(1).toLowerCase()],
    ['D prefix',              'D' + base.slice(1)],
    ['contains digit 1',      'G' + '1'.repeat(55)],  // 1 is not in base32
    ['empty string',          ''],
    ['number',                56 as unknown as string],
    ['null',                  null as unknown as string],
  ])('rejects %s', (_label, addr) => {
    expect(isPlausibleStellarAddress(addr)).toBe(false);
  });
});

// ── isValidTxHash ─────────────────────────────────────────────────────────────

describe('isValidTxHash', () => {
  it.each([
    ['exactly 8 chars',  'abcd1234'],
    ['exactly 64 chars', 'a'.repeat(64)],
    ['mixed case alpha', 'AbCdEfGh'],
    ['hex-style',        'deadbeef12345678'],
    ['uppercase',        'ABCDEF1234567890'],
  ])('accepts %s', (_label, hash) => {
    expect(isValidTxHash(hash)).toBe(true);
  });

  it.each([
    ['7 chars (too short)',  'abcdef1'],
    ['65 chars (too long)',  'a'.repeat(65)],
    ['contains slash',       'abc/defg'],
    ['contains dot',         'abc.defg'],
    ['contains hyphen',      'abc-defg'],
    ['contains space',       'abc defg'],
    ['empty string',         ''],
    ['null',                 null as unknown as string],
  ])('rejects %s', (_label, hash) => {
    expect(isValidTxHash(hash)).toBe(false);
  });
});

// ── isFiniteAmount ────────────────────────────────────────────────────────────

describe('isFiniteAmount', () => {
  it.each([
    ['zero',         0],
    ['positive int', 100],
    ['positive float', 0.001],
  ])('accepts %s', (_label, v) => {
    expect(isFiniteAmount(v)).toBe(true);
  });

  it.each([
    ['negative',    -1],
    ['Infinity',    Infinity],
    ['-Infinity',   -Infinity],
    ['NaN',         NaN],
    ['string',      '5' as unknown as number],
    ['null',        null as unknown as number],
  ])('rejects %s', (_label, v) => {
    expect(isFiniteAmount(v)).toBe(false);
  });
});

// ── isPositiveAmount ──────────────────────────────────────────────────────────

describe('isPositiveAmount', () => {
  it.each([
    ['1',      1],
    ['0.001',  0.001],
    ['1e6',    1_000_000],
  ])('accepts %s', (_label, v) => {
    expect(isPositiveAmount(v)).toBe(true);
  });

  it.each([
    ['zero',      0],
    ['negative',  -0.01],
    ['Infinity',  Infinity],
    ['NaN',       NaN],
    ['string',    '1' as unknown as number],
    ['null',      null as unknown as number],
  ])('rejects %s', (_label, v) => {
    expect(isPositiveAmount(v)).toBe(false);
  });
});

// ── isValidCurrency ───────────────────────────────────────────────────────────

describe('isValidCurrency', () => {
  it.each([
    ['USDC',          'USDC'],
    ['XLM',           'XLM'],
    ['ab (min 2)',     'ab'],
    ['ABCDEFGHIJKL',  'ABCDEFGHIJKL'], // 12 chars
    ['lowercase ok',  'usdc'],
  ])('accepts %s', (_label, v) => {
    expect(isValidCurrency(v)).toBe(true);
  });

  it.each([
    ['single char',        'A'],
    ['13 chars',           'A'.repeat(13)],
    ['contains dollar',    'US$'],
    ['contains digit',     'US1C'],
    ['contains space',     'US DC'],
    ['empty string',       ''],
    ['number',             42 as unknown as string],
    ['null',               null as unknown as string],
  ])('rejects %s', (_label, v) => {
    expect(isValidCurrency(v)).toBe(false);
  });
});


describe('evalVaultActionAuth reason codes', () => {
  it('keeps network and connectivity reasons machine readable', () => {
    const input = { action: 'cancel_vault' as const, vault: { status: 'active', creatorAddress: ACCOUNT_A } as import('../../types/vault').Vault, walletAddress: ACCOUNT_A, walletNetwork: 'PUBLIC' as const };
    try {
      environment.mismatch = true;
      expect(evalVaultActionAuth(input).reasons).toEqual(['wrong-testnet']);
      expect(evalVaultActionAuth({ ...input, expectedNetwork: 'PUBLIC' }).reasons).toEqual(['wrong-mainnet']);
      environment.mismatch = false;
      environment.api = true;
      environment.status = 'offline';
      expect(evalVaultActionAuth(input).reasons).toEqual(['offline']);
      environment.status = 'api-down';
      expect(evalVaultActionAuth(input).reasons).toEqual(['api-unavailable']);
    } finally {
      Object.assign(environment, { api: false, status: 'online', mismatch: false });
    }
  });
  const vault = {
    status: 'active', creatorAddress: ACCOUNT_A, verifierAddress: ACCOUNT_B,
  } as import('../../types/vault').Vault;
  const evaluate = (overrides: Partial<Parameters<typeof evalVaultActionAuth>[0]> = {}) =>
    evalVaultActionAuth({ action: 'validate_milestone', vault, walletAddress: ACCOUNT_A, walletNetwork: 'TESTNET', ...overrides });

  it('returns codes rather than display text for disconnected and invalid wallets', () => {
    expect(evaluate({ walletAddress: null })).toEqual({ allowed: false, reasons: ['wallet-required'] });
    expect(evaluate({ walletAddress: 'invalid' })).toEqual({ allowed: false, reasons: ['wallet-invalid'] });
  });
  it('retains role restrictions in API and offline modes', () => {
    expect(evaluate()).toEqual({ allowed: true, reasons: [] });
    expect(evaluate({ mode: 'api' })).toEqual({ allowed: false, reasons: ['verifier-only'] });
    expect(evaluate({ mode: 'api', walletAddress: ACCOUNT_B })).toEqual({ allowed: true, reasons: [] });
    expect(evaluate({ action: 'extend_deadline', mode: 'api' }).reasons).toEqual(['unsupported']);
    expect(evaluate({ action: 'cancel_vault', walletAddress: ACCOUNT_B }).reasons).toEqual(['creator-only']);
    expect(evaluate({ walletAddress: CONTRACT_ADDRESS }).reasons).toEqual(['creator-or-verifier']);
  });
  it('preserves all applicable denials for settled vaults', () => {
    expect(evaluate({ vault: { ...vault, status: 'completed' } })).toEqual({
      allowed: false, reasons: ['settled', 'no-pending-milestone'],
    });
  });
});

// ── evalVaultActionAuth: creator cancellation (#1778) ────────────────────────

const CREATOR = ACCOUNT_A;
const VERIFIER = ACCOUNT_B;

function makeVault(overrides: Partial<Vault> = {}): Vault {
  return {
    id: 'vault-1778',
    name: 'Cancellation Vault',
    status: 'active',
    amount: 100,
    currency: 'USDC',
    createdAt: '2026-01-01T00:00:00.000Z',
    deadline: '2026-12-31T00:00:00.000Z',
    creatorAddress: CREATOR,
    verifierAddress: VERIFIER,
    successAddress: CREATOR,
    failureAddress: VERIFIER,
    contractAddress: CONTRACT_ADDRESS,
    milestones: [],
    transactions: [],
    ...overrides,
  };
}

describe('evalVaultActionAuth cancel_vault (issue #1778)', () => {
  const input = (walletAddress: string, mode: 'api' | 'offline' = 'api') => ({
    action: 'cancel_vault' as const,
    vault: makeVault(),
    walletAddress,
    walletNetwork: 'TESTNET' as const,
    expectedNetwork: 'TESTNET' as const,
    mode,
  });

  it('allows the creator to cancel in API mode', () => {
    const result = evalVaultActionAuth(input(CREATOR));

    expect(result.allowed).toBe(true);
    expect(result.reasons).toEqual([]);
  });

  it('denies the verifier cancelling in API mode', () => {
    const result = evalVaultActionAuth(input(VERIFIER));

    expect(result.allowed).toBe(false);
    expect(result.reasons.join(' ')).toMatch(/creator/i);
  });

  it('keeps the offline demo rules for cancel', () => {
    expect(evalVaultActionAuth(input(CREATOR, 'offline')).allowed).toBe(true);
  });
});
