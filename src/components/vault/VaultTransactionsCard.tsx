import { useLocale, useT, type MessageKey } from "../../i18n";
import { Link } from "react-router-dom";
import { Text } from "../Text";
import type { WalletNetwork } from "../../context/WalletContext";
import { getExplorerTxUrl } from "../../utils/explorer";
import { formatDateTime, formatUsdc } from "../../utils/format";
import { truncateMiddle } from "../../utils/truncate";
import type { Vault } from "../../types/vault";
import { VaultCard } from "./VaultCard";
import "./vaultDetail.css";

const TX_LABELS: Record<string, MessageKey> = {
  create: "vault.detail.txCreate",
  validate: "vault.detail.txValidate",
  release: "vault.detail.txRelease",
  redirect: "vault.detail.txRedirect",
  unknown: "vault.detail.txUnknown",
};

export interface VaultTransactionsCardProps {
  vault: Vault;
  network: WalletNetwork | null;
}

export function VaultTransactionsCard({
  vault,
  network,
}: VaultTransactionsCardProps) {
  const t = useT();
  const { locale } = useLocale();
  return (
    <VaultCard>
      <div className="vault-tx-header">
        <Text role="caption" as="div" className="vault-tx-header__title">
          {t("vault.detail.transactions")}
        </Text>
        <Link
          to={`/vaults/${vault.id}/transactions`}
          className="vault-tx-header__view-all"
        >
          {t("vault.detail.viewAll")}
        </Link>
      </div>
      <div className="vault-tx-list">
        {vault.transactions.map((tx) => {
          const explorerUrl = getExplorerTxUrl(tx.hash, network);
          return (
            <div key={tx.id} className="vault-tx-row">
              <div>
                <Text role="caption" as="div" className="vault-tx-row__type">
                  {TX_LABELS[tx.type] ? t(TX_LABELS[tx.type]) : tx.type}
                </Text>
                <Text role="caption" as="div" className="vault-tx-row__muted">
                  {formatDateTime(tx.timestamp, undefined, locale)}
                </Text>
              </div>
              <div className="vault-tx-row__right">
                {tx.amount != null && (
                  <Text role="caption" as="span" className="vault-tx-row__amount">
                    {formatUsdc(tx.amount, { locale })} {vault.currency}
                  </Text>
                )}
                <div className="vault-tx-row__hash-group">
                  <Text role="mono" as="span" className="vault-tx-row__hash">
                    {truncateMiddle(tx.hash, 8, 6)}
                  </Text>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(tx.hash).catch(() => {});
                    }}
                    title={t("vault.detail.copyHash")}
                    className="vault-tx-row__copy-btn"
                  >
                    ⎘
                  </button>
                  {explorerUrl && (
                    <a
                      href={explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="vault-tx-row__explorer-link"
                    >
                      ↗
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </VaultCard>
  );
}
