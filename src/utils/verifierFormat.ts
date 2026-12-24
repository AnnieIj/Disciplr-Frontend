import { formatUsdc } from './format';

/** Legacy verifier payloads use English grouping and an optional USDC suffix. */
export function formatVerifierAmount(value: string, locale?: string): string {
  const amount = value.replace(/USDC\s*$/i, '').replace(/,/g, '').trim();
  try {
    return `${formatUsdc(amount, { exact: true, locale })} USDC`;
  } catch {
    return '—';
  }
}
