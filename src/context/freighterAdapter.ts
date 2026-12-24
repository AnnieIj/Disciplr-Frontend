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

type UnknownRecord = Record<string, unknown> | null | undefined;

const readBool = (value: unknown, fallback: boolean): boolean => {
  if (typeof value === 'boolean') return value;
  if (value && typeof value === 'object') {
    const inner = (value as Record<string, unknown>).isAllowed;
    if (typeof inner === 'boolean') return inner;
  }
  return fallback;
};

const readString = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    const inner = (value as Record<string, unknown>).address;
    if (typeof inner === 'string') return inner;
  }
  return '';
};

const readNetwork = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    const inner = (value as Record<string, unknown>).network;
    if (typeof inner === 'string') return inner;
  }
  return '';
};

const readError = (raw: UnknownRecord): unknown => raw?.error;

/** Production adapter — delegates to @stellar/freighter-api and normalises shapes. */
export const defaultFreighterAdapter: FreighterAdapter = {
  isAllowed: async () => {
    const raw = (await isAllowed()) as UnknownRecord;
    return { isAllowed: readBool(raw?.isAllowed, false), error: readError(raw) };
  },

  setAllowed: async () => {
    const raw = (await setAllowed()) as UnknownRecord;
    return { isAllowed: readBool(raw?.isAllowed, true), error: readError(raw) };
  },

  requestAccess: async () => {
    const raw: unknown = await requestAccess();
    // The extension resolves the public address string on grant and `false`
    // (or an error object) on denial; normalise both into the result shape.
    if (typeof raw === 'boolean') {
      return { address: raw ? 'granted' : '', error: undefined };
    }
    if (typeof raw === 'string') {
      return { address: raw, error: undefined };
    }
    const record = (typeof raw === 'object' && raw !== null ? raw : {}) as UnknownRecord;
    return { address: readString(record?.address), error: readError(record) };
  },

  getAddress: async () => {
    const raw = (await getAddress()) as UnknownRecord;
    return { address: readString(raw?.address), error: readError(raw) };
  },

  getNetworkDetails: async () => {
    const raw = (await getNetworkDetails()) as unknown;
    const networkPassphrase =
      raw && typeof raw === 'object'
        ? (raw as Record<string, unknown>).networkPassphrase
        : undefined;
    return {
      network: readNetwork(raw),
      networkPassphrase: typeof networkPassphrase === 'string' ? networkPassphrase : undefined,
      error: raw && typeof raw === 'object' ? readError(raw as UnknownRecord) : undefined,
    };
  },
};
