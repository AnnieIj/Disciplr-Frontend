import { useLocale, useT, type MessageKey, type TranslateFn } from "../i18n";
import { AlertTriangle, CheckCircle2, Clock3, RotateCcw } from 'lucide-react';
import { useWallet } from '../context/WalletContext';
import type { WalletNetwork } from '../context/WalletContext';
import { Text } from './Text';
import { SafeLink } from './SafeLink';
import { getExplorerTxUrl } from '../utils/explorer';
import { truncateMiddle as truncateMiddleCanonical } from '../utils/truncate';
import {
  isPlausibleStellarAddress,
  isValidCurrency,
  isValidTxHash,
} from '../utils/vaultState';
import { formatDateTime, formatUsdc } from '../utils/format';
import './FundReleaseStatus.css';

export type FundReleaseOutcome = 'released' | 'redirected' | 'returned' | 'pending';

export interface SettlementTransaction {
  hash?: string;
  timestamp?: string;
}

export interface FundReleaseStatusProps {
  outcome: FundReleaseOutcome;
  destinationAddress?: string;
  amount: number;
  currency: string;
  transaction?: SettlementTransaction;
  /** The network the vault contract lives on. When provided alongside the
   *  wallet's network, a mismatch is surfaced instead of silently generating
   *  an explorer link for the wrong network. */
  network?: WalletNetwork;
}

/**
 * Explicit bounds for the fund-release state.
 *
 * - `MAX_AMOUNT` guards against absurd numeric values that would overflow
 *   locale formatting or mislead users.
 * - `MAX_CURRENCY_LENGTH` bounds the currency symbol/name.
 * - `MAX_ADDRESS_LENGTH` and `MAX_HASH_LENGTH` bound the strings we render
 *   and pass to SafeLink / explorer URL builders.
 */
export const MAX_AMOUNT = 1_000_000_000_000; // 1e12
export const MAX_CURRENCY_LENGTH = 16;
export const MAX_ADDRESS_LENGTH = 128;
export const MAX_HASH_LENGTH = 128;

/**
 * Display wrapper around the canonical `truncateMiddle` (utils/truncate) that
 * keeps this component's public contract: missing or non-string values render
 * as 'Unavailable' instead of an empty string.
 */
export function truncateMiddle(value: string, prefixLength = 6, suffixLength = 4): string {
  if (typeof value !== 'string' || value.length === 0) {
    return 'Unavailable';
  }
  return truncateMiddleCanonical(value, prefixLength, suffixLength);
}

function networkLabel(network: WalletNetwork | null | undefined): string {
  return network === 'PUBLIC' ? 'mainnet' : 'testnet';
}

function formatTimestamp(t: TranslateFn, locale: string, timestamp?: string): string {
  if (!timestamp) {
    return t("vault.detail.pendingConfirmation");
  }

  const parsed = new Date(timestamp);
  if (!Number.isFinite(parsed.getTime())) {
    return t("vault.detail.unknown");
  }

  return formatDateTime(parsed, undefined, locale);
}

const OUTCOME_COPY = {
  released: {
    title: "vault.detail.releasedTitle",
    description: "vault.detail.releasedBody",
    icon: CheckCircle2,
  },
  redirected: {
    title: "vault.detail.redirectedTitle",
    description: "vault.detail.redirectedBody",
    icon: AlertTriangle,
  },
  returned: {
    title: "vault.detail.returnedTitle",
    description: "vault.detail.returnedBody",
    icon: RotateCcw,
  },
  pending: {
    title: "vault.detail.pendingTitle",
    description: "vault.detail.pendingBody",
    icon: Clock3,
  },
} satisfies Record<FundReleaseOutcome, { title: MessageKey; description: MessageKey; icon: typeof CheckCircle2 }>;

export function FundReleaseStatus({
  outcome,
  destinationAddress,
  amount,
  currency,
  transaction,
  network,
}: FundReleaseStatusProps) {
  const t = useT();
  const { locale } = useLocale();
  const { network: walletNetwork } = useWallet();
  const copy = OUTCOME_COPY[outcome] ?? OUTCOME_COPY.pending;
  const Icon = copy.icon;
  const hash = transaction?.hash;
  const validHash = isValidTxHash(hash);
  const explorerNetwork = network ?? walletNetwork;
  const txExplorerUrl = hash ? explorerUrl(hash, explorerNetwork) : '';
  const walletNetworkMismatch =
    network !== undefined &&
    walletNetwork !== null &&
    network !== walletNetwork;

  const displayAmount =
    typeof amount === 'number' && Number.isFinite(amount) && amount >= 0
      ? formatUsdc(amount, { locale })
      : t("vault.detail.unavailable");
  const displayCurrency = isValidCurrency(currency) ? currency : t("vault.detail.unknownCurrency");
  const safeDestination =
    typeof destinationAddress === 'string' && destinationAddress.length > 0
      ? destinationAddress
      : undefined;
  const destinationVerified = isPlausibleStellarAddress(safeDestination);

  return (
    <section
      className={`fund-release-status fund-release-status--${outcome}`}
      aria-label={t("vault.detail.settlementAria", { status: t(copy.title) })}
    >
      <div className="fund-release-status__header">
        <span
          className={`fund-release-status__icon fund-release-status__icon--${outcome}`}
          aria-hidden="true"
        >
          <Icon size={22} />
        </span>
        <div>
          <Text role="title" as="h2" className="fund-release-status__title">
            {t(copy.title)}
          </Text>
          <Text role="body" as="p" className="fund-release-status__description">
            {t(copy.description)}
          </Text>
        </div>
      </div>

      {outcome === 'pending' ? (
        <Text role="body" as="p" className="fund-release-status__pending-copy">
          {t("vault.detail.settlementDetails")}
        </Text>
      ) : (
        <>
          {walletNetworkMismatch && (
            <p
              className="fund-release-status__network-warning"
              role="status"
              aria-label={t("vault.detail.networkMismatch")}
            >
              {t("vault.detail.networkMismatchBody", { network: networkLabel(network), walletNetwork: networkLabel(walletNetwork) })}
            </p>
          )}
          <div className="fund-release-status__grid">
            <div className="fund-release-status__field">
              <Text role="caption" as="span" className="fund-release-status__label">
                {t("vault.detail.destination")}
              </Text>
              {safeDestination ? (
                <Text
                  role="mono"
                  as="span"
                  className="fund-release-status__value"
                  title={safeDestination}
                  aria-label={t("vault.detail.destinationAria", { address: safeDestination })}
                >
                  {truncateMiddle(safeDestination)}
                  {!destinationVerified && (
                    <span className="fund-release-status__unverified"> {t("vault.detail.unverified")}</span>
                  )}
                </Text>
              ) : (
                <Text role="caption" as="span" className="fund-release-status__label">
                  {t("vault.detail.notAvailable")}
                </Text>
              )}
            </div>
            <div className="fund-release-status__field">
              <Text role="caption" as="span" className="fund-release-status__label">
                {t("common.amount")}
              </Text>
              <Text role="mono" as="span" className="fund-release-status__value">
                {displayAmount} {displayCurrency}
              </Text>
            </div>
            <div className="fund-release-status__field">
              <Text role="caption" as="span" className="fund-release-status__label">
                {t("vault.detail.settled")}
              </Text>
              <Text role="caption" as="span" className="fund-release-status__value">
                {formatTimestamp(t, locale, transaction?.timestamp)}
              </Text>
            </div>
            <div className="fund-release-status__field">
              <Text role="caption" as="span" className="fund-release-status__label">
                {t("vault.detail.transaction")}
              </Text>
              {validHash && hash && txExplorerUrl ? (
                <SafeLink
                  className="fund-release-status__link"
                  href={txExplorerUrl}
                  title={hash}
                  aria-label={t("vault.detail.txExplorer", { hash, network: explorerNetwork === "PUBLIC" ? "Public" : "Testnet" })}
                >
                  {truncateMiddle(hash, 8, 6)}
                </SafeLink>
              ) : hash ? (
                <Text role="caption" as="span" className="fund-release-status__label">
                  {t("vault.detail.invalidHash")}
                </Text>
              ) : (
                <Text role="caption" as="span" className="fund-release-status__label">
                  {t("vault.detail.pendingTx")}
                </Text>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function explorerUrl(hash: string, network: WalletNetwork | null | undefined): string {
  return getExplorerTxUrl(hash, network ?? null);
}