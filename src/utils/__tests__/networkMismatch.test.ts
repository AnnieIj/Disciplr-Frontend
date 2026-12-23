import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EXPECTED_NETWORK,
  getNetworkMismatchMessage,
  isNetworkMismatch,
  isWrongNetworkResponse,
  resolveExpectedNetwork,
  toBackendNetworkId,
} from '../networkMismatch';

describe('resolveExpectedNetwork', () => {
  it('keeps supported expected network values', () => {
    expect(resolveExpectedNetwork('TESTNET')).toBe('TESTNET');
    expect(resolveExpectedNetwork('PUBLIC')).toBe('PUBLIC');
  });

  it('falls back to TESTNET for missing or unsupported config values', () => {
    expect(resolveExpectedNetwork(undefined)).toBe(DEFAULT_EXPECTED_NETWORK);
    expect(resolveExpectedNetwork(null)).toBe(DEFAULT_EXPECTED_NETWORK);
    expect(resolveExpectedNetwork('FUTURENET')).toBe(DEFAULT_EXPECTED_NETWORK);
  });
});

describe('isNetworkMismatch', () => {
  it('returns false when the wallet network matches the expected app network', () => {
    expect(isNetworkMismatch('TESTNET', 'TESTNET')).toBe(false);
    expect(isNetworkMismatch('PUBLIC', 'PUBLIC')).toBe(false);
  });

  it('returns true when the wallet network differs from the expected app network', () => {
    expect(isNetworkMismatch('PUBLIC', 'TESTNET')).toBe(true);
    expect(isNetworkMismatch('TESTNET', 'PUBLIC')).toBe(true);
  });

  it('does not warn while the wallet is disconnected or still loading network state', () => {
    expect(isNetworkMismatch(null, 'TESTNET')).toBe(false);
    expect(isNetworkMismatch(undefined, 'PUBLIC')).toBe(false);
  });

  it('treats unsupported connected wallet network values as mismatches', () => {
    expect(isNetworkMismatch('FUTURENET', 'TESTNET')).toBe(true);
    expect(isNetworkMismatch('CUSTOM', 'PUBLIC')).toBe(true);
  });
});

describe('toBackendNetworkId', () => {
  it('maps TESTNET to testnet and PUBLIC to mainnet', () => {
    expect(toBackendNetworkId('TESTNET')).toBe('testnet');
    expect(toBackendNetworkId('PUBLIC')).toBe('mainnet');
  });

  it('returns undefined for unknown, missing, or unmapped values', () => {
    expect(toBackendNetworkId(null)).toBeUndefined();
    expect(toBackendNetworkId(undefined)).toBeUndefined();
    expect(toBackendNetworkId('')).toBeUndefined();
    expect(toBackendNetworkId('FUTURENET')).toBeUndefined();
    expect(toBackendNetworkId('DEVNET')).toBeUndefined();
    expect(toBackendNetworkId('CUSTOM')).toBeUndefined();
    expect(toBackendNetworkId('testnet')).toBeUndefined();
    expect(toBackendNetworkId('mainnet')).toBeUndefined();
  });
});

describe('wrong-network error helpers', () => {
  it('detects wrong-network responses case-insensitively', () => {
    expect(isWrongNetworkResponse('Invalid network identifier (wrong-network)')).toBe(true);
    expect(isWrongNetworkResponse('WRONG-NETWORK')).toBe(true);
    expect(isWrongNetworkResponse('bad request', 'detail: wrong-network')).toBe(true);
    expect(isWrongNetworkResponse('Invalid wallet address format')).toBe(false);
    expect(isWrongNetworkResponse(undefined, undefined)).toBe(false);
  });

  it('formats mismatch message matching NetworkMismatchBanner copy when networks differ', () => {
    expect(getNetworkMismatchMessage('PUBLIC', 'TESTNET')).toBe(
      'Wrong wallet network. Freighter is on Mainnet, but Disciplr expects Testnet. Switch Freighter before creating or validating vaults.',
    );
  });

  it('avoids contradictory wallet/expected labels when server rejects network', () => {
    const message = getNetworkMismatchMessage('TESTNET', 'TESTNET');
    expect(message).toContain('Wrong wallet network.');
    expect(message).toContain('Disciplr expects Testnet.');
    expect(message).not.toContain('Freighter is on Testnet');
  });
});
