import { useLocale, useT, type TranslateFn } from "../../i18n";
import { FundReleaseStatus } from "../FundReleaseStatus";
import { Text } from "../Text";
import { VaultMetaPanel } from "../VaultMetaPanel";
import type { WalletNetwork } from "../../context/WalletContext";
import { formatDateTime, formatUsdc } from "../../utils/format";
import { APP_EXPECTED_NETWORK } from "../../utils/networkMismatch";
import {
  buildFundReleaseView,
  detectSettlementAnomalies,
} from "../../utils/vaultState";
import type { Vault } from "../../types/vault";
import { InfoRow } from "./InfoRow";
import { VaultCard } from "./VaultCard";
import "./vaultDetail.css";

function durationLabel(start: string, end: string, t: TranslateFn): string {
  const days = Math.round(
    (new Date(end).getTime() - new Date(start).getTime()) / 86400000,
  );
  if (days >= 365) return t("vault.detail.durationYears", { count: Math.round(days / 365) });
  if (days >= 30) return t("vault.detail.durationMonths", { count: Math.round(days / 30) });
  return t("vault.detail.durationDays", { count: days });
}

export interface VaultInfoSectionProps {
  vault: Vault;
  network: WalletNetwork | null;
}

export function VaultInfoSection({ vault, network }: VaultInfoSectionProps) {
  const t = useT();
  const { locale } = useLocale();
  const settlement = buildFundReleaseView(vault);
  const settlementAnomalies = detectSettlementAnomalies(vault);

  return (
    <>
      <div className="vault-info-grid">
        <VaultCard>
          <Text role="caption" as="div" className="vault-section-heading">
            {t("vault.detail.info")}
          </Text>
          <div className="vault-info-list">
            <InfoRow label={t("vault.detail.created")} value={formatDateTime(vault.createdAt, undefined, locale)} />
            <InfoRow label={t("common.deadline")} value={formatDateTime(vault.deadline, undefined, locale)} />
            <InfoRow
              label={t("vault.detail.duration")}
              value={durationLabel(vault.createdAt, vault.deadline, t)}
            />
            <InfoRow
              label={t("common.amount")}
              value={`${formatUsdc(vault.amount, { locale })} ${vault.currency}`}
            />
          </div>
        </VaultCard>

        <VaultCard>
          <VaultMetaPanel
            network={network}
            creatorAddress={vault.creatorAddress}
            verifierAddress={vault.verifierAddress}
            successAddress={vault.successAddress}
            failureAddress={vault.failureAddress}
            contractAddress={vault.contractAddress}
          />
        </VaultCard>
      </div>

      {settlementAnomalies.length > 0 && (
        <div
          role="alert"
          aria-label={t("vault.detail.settlementNotice")}
          className="vault-alert vault-alert--spaced-bottom"
        >
          <Text role="caption" as="p" className="vault-alert__title">
            {t("vault.detail.settlementUnverified")}
          </Text>
          <ul className="vault-alert__list">
            {settlementAnomalies.map((anomaly) => (
              <li key={anomaly}>{anomaly}</li>
            ))}
          </ul>
        </div>
      )}
      <FundReleaseStatus {...settlement} network={APP_EXPECTED_NETWORK} />
    </>
  );
}
