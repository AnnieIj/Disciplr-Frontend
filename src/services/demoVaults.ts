/**
 * Demo overlay vaults for fixture/demo mode.
 *
 * `mergeDemoVaults` overlays these rows onto whatever the (fixture) loader
 * returned: a demo vault replaces a fetched vault with the same id and any
 * additional demo vaults are appended, so demo data stays visible even when
 * the fixture source already has rows.
 */

import type { Vault } from '../types/vault';

export const DEMO_VAULTS: readonly Vault[] = [
  {
    id: 'demo-1',
    name: 'Alpha Vault',
    amount: 12500,
    currency: 'USDC',
    status: 'active',
    deadline: '2024-07-15T10:00:00Z',
  },
  {
    id: 'demo-2',
    name: 'Beta Reserve',
    amount: 4200.5,
    currency: 'USDC',
    status: 'completed',
    deadline: '2024-01-01T09:00:00Z',
  },
  {
    id: 'demo-3',
    name: 'Gamma Fund',
    amount: 8800,
    currency: 'USDC',
    status: 'failed',
    deadline: '2023-12-01T08:00:00Z',
  },
] as const;

/** Overlays `demoVaults` onto `items`, matching by id. */
export function mergeDemoVaults(
  items: readonly Vault[],
  demoVaults: readonly Vault[] = DEMO_VAULTS,
): Vault[] {
  const byId = new Map<string, Vault>();
  for (const item of items) byId.set(item.id, item);
  for (const demo of demoVaults) byId.set(demo.id, { ...demo });
  return [...byId.values()];
}
