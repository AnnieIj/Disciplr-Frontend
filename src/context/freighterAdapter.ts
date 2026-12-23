/**
 * FreighterAdapter
 *
 * A thin interface over @stellar/freighter-api so the wallet provider can be
 * tested without touching the real browser extension. Swap this with a fake
 * implementation in tests or future wallet integrations.
 */

import {
  isAllowed,
  setAllowed,
  requestAccess,
  getAddress,
  getNetworkDetails,
} from '@stellar/freighter-api';

export type FreighterAllowedResult = { isAllowed: boolean; error?: unknown };
export type FreighterSetAllowedResult = { isAllowed: boolean; error?: unknown };
export type FreighterRequestAccessResult = { address: string; error?: unknown };
export type FreighterAddressResult = { address: string; error?: unknown };
export type FreighterNetworkDetailsResult = {
  network: string;
  networkPassphrase?: string;
  error?: unknown;
};

export interface FreighterAdapter {
  isAllowed(): Promise<FreighterAllowedResult>;
  setAllowed(): Promise<FreighterSetAllowedResult>;
  requestAccess(): Promise<FreighterRequestAccessResult>;
  getAddress(): Promise<FreighterAddressResult>;
  getNetworkDetails(): Promise<FreighterNetworkDetailsResult>;
}

/** Production adapter — delegates directly to @stellar/freighter-api. */
export const defaultFreighterAdapter: FreighterAdapter = {
  isAllowed,
  setAllowed,
  requestAccess,
  getAddress,
  getNetworkDetails,
  setAllowed: async () => {
    await setAllowed();
  },
  requestAccess: async () => {
    const result = await requestAccess();
    return Boolean(result?.address);
  },
};
