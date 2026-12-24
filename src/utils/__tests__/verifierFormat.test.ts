import { afterEach, describe, expect, it } from 'vitest';
import { formatVerifierAmount } from '../verifierFormat';
import { setTestLocale } from '../format';

afterEach(() => setTestLocale(null));
describe('verifier amount formatting', () => {
  it('localises legacy grouped USDC payloads without losing precision', () => {
    setTestLocale('es');
    expect(formatVerifierAmount('10,000.0000001 USDC')).toBe('10.000,0000001 USDC');
    expect(formatVerifierAmount('0.0000001')).toBe('0,0000001 USDC');
  });
  it('preserves the English grouping and handles malformed payloads', () => {
    setTestLocale('en');
    expect(formatVerifierAmount('10,000 USDC')).toBe('10,000 USDC');
    expect(formatVerifierAmount('not an amount')).toBe('—');
  });
});
