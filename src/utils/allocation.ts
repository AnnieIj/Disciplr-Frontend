/**
 * Integer-stroop allocation utilities for per-milestone USDC amounts.
 *
 * All money maths is done in integer stroops (1 USDC = 10_000_000 stroops)
 * so floating-point rounding can never lose or create value.
 *
 * Rules:
 *  - allocateStroops(total, n) distributes `total` evenly across `n` slots.
 *  - The remainder (total % n) is added to the last slot.
 *  - Each slot therefore differs by at most 1 stroop from every other slot.
 *  - sumStroops(amounts) returns the exact integer sum.
 */

export const STROOPS_PER_USDC = 10_000_000n; // 1 USDC = 10^7 stroops

/**
 * Convert a USDC string (e.g. "10.5") to an integer stroop count (BigInt).
 * Returns 0n for blank / unparseable input so callers stay safe.
 */
export function usdcToStroops(usdc: string): bigint {
  const trimmed = usdc.trim();
  if (!trimmed) return 0n;
  const dotIdx = trimmed.indexOf('.');
  if (dotIdx === -1) {
    // Integer value
    try {
      return BigInt(trimmed) * STROOPS_PER_USDC;
    } catch {
      return 0n;
    }
  }
  const intPart = trimmed.slice(0, dotIdx);
  const decPart = trimmed.slice(dotIdx + 1, dotIdx + 8).padEnd(7, '0');
  try {
    return BigInt(intPart) * STROOPS_PER_USDC + BigInt(decPart);
  } catch {
    return 0n;
  }
}

/**
 * Convert an integer stroop count back to a USDC string with up to 7 decimal
 * places and no trailing zeros.
 */
export function stroopsToUsdc(stroops: bigint): string {
  if (stroops < 0n) return '0';
  const intPart = stroops / STROOPS_PER_USDC;
  const decPart = stroops % STROOPS_PER_USDC;
  if (decPart === 0n) return String(intPart);
  const decStr = String(decPart).padStart(7, '0').replace(/0+$/, '');
  return `${intPart}.${decStr}`;
}

/**
 * Distribute `totalStroops` evenly across `n` buckets.
 * The last bucket absorbs the remainder so the array sums exactly to `total`.
 *
 * @example
 *   allocateStroops(10n, 3) → [3n, 3n, 4n]  // sum = 10
 *   allocateStroops(9n, 3)  → [3n, 3n, 3n]  // sum = 9
 */
export function allocateStroops(totalStroops: bigint, n: number): bigint[] {
  if (n <= 0) return [];
  if (totalStroops <= 0n) return Array(n).fill(0n);
  const count = BigInt(n);
  const base = totalStroops / count;
  const remainder = totalStroops % count;
  return Array.from({ length: n }, (_, i) =>
    i === n - 1 ? base + remainder : base,
  );
}

/**
 * Sum an array of stroop amounts.
 */
export function sumStroops(amounts: bigint[]): bigint {
  return amounts.reduce((acc, v) => acc + v, 0n);
}

/**
 * Distribute a USDC amount string evenly across `n` milestones.
 * Returns an array of USDC strings (up to 7 decimal places each).
 * The last element absorbs the remainder so the values sum exactly to `total`.
 */
export function autoSplitUsdc(total: string, n: number): string[] {
  const totalStroops = usdcToStroops(total);
  const splits = allocateStroops(totalStroops, n);
  return splits.map(stroopsToUsdc);
}

/**
 * Space `n` due-date slots evenly between `startIso` (exclusive) and
 * `endIso` (inclusive), returning ISO-8601 strings.
 * Returns an empty array when either date is invalid or `n <= 0`.
 */
export function evenlySpacedDates(
  startIso: string,
  endIso: string,
  n: number,
): string[] {
  if (n <= 0) return [];
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];
  const step = (end - start) / n;
  return Array.from({ length: n }, (_, i) =>
    new Date(start + step * (i + 1)).toISOString(),
  );
}
