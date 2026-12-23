import type { WalletNetwork } from '../context/WalletContext';
import { env } from '../config/env';

type NetworkLike = WalletNetwork | string | null | undefined;

export const DEFAULT_EXPECTED_NETWORK: WalletNetwork = 'TESTNET';

export function resolveExpectedNetwork(value: NetworkLike): WalletNetwork {
  return value === 'PUBLIC' ? 'PUBLIC' : DEFAULT_EXPECTED_NETWORK;
}

export const APP_EXPECTED_NETWORK = resolveExpectedNetwork(
  env.disciplrNetwork,
);

function isKnownNetwork(value: NetworkLike): value is WalletNetwork {
  return value === 'TESTNET' || value === 'PUBLIC';
}

export type BackendNetworkId = 'mainnet' | 'testnet';

export function toBackendNetworkId(
  network: NetworkLike,
): BackendNetworkId | undefined {
  if (network === 'TESTNET') return 'testnet';
  if (network === 'PUBLIC') return 'mainnet';
  return undefined;
}

export function isWrongNetworkResponse(
  serverError?: string,
  message?: string,
): boolean {
  const candidate = `${serverError ?? ''} ${message ?? ''}`.toLowerCase();
  return candidate.includes('wrong-network');
}

export function getNetworkMismatchMessage(
  walletNetwork?: NetworkLike,
  expectedNetwork: NetworkLike = APP_EXPECTED_NETWORK,
): string {
  const resolvedExpected = resolveExpectedNetwork(expectedNetwork);
  const expectedLabel = resolvedExpected === 'PUBLIC' ? 'Mainnet' : 'Testnet';
  if (
    walletNetwork != null &&
    isKnownNetwork(walletNetwork) &&
    walletNetwork !== resolvedExpected
  ) {
    const walletLabel = walletNetwork === 'PUBLIC' ? 'Mainnet' : 'Testnet';
    return `Wrong wallet network. Freighter is on ${walletLabel}, but Disciplr expects ${expectedLabel}. Switch Freighter before creating or validating vaults.`;
  }
  return `Wrong wallet network. Disciplr expects ${expectedLabel}. Switch Freighter and try again.`;
}

export function isNetworkMismatch(
  walletNetwork: NetworkLike,
  expectedNetwork: NetworkLike = APP_EXPECTED_NETWORK,
) {
  if (walletNetwork == null) {
    return false;
  }

  if (!isKnownNetwork(walletNetwork)) {
    return true;
  }

  return walletNetwork !== resolveExpectedNetwork(expectedNetwork);
}
