import { formatVaultActionDenyReason } from "../../i18n/vaultDetail";
import { useLocale, useT } from "../../i18n";
import { Link } from "react-router-dom";
import { StatusChip } from "../StatusChip";
import { Text } from "../Text";
import { WalletConnectButton } from "../Wallet/WalletConnectButton";
import type { WalletNetwork } from "../../context/WalletContext";
import { useVaultStatementExport } from "../../hooks/useVaultStatementExport";
import { formatUsdc } from "../../utils/format";
import { createVaultPrefillFromVault } from "../../utils/vaultPrefill";
import {
  isApiMode,
  type VaultAction,
  type VaultActionAuth,
} from "../../utils/vaultState";
import type { Vault } from "../../types/vault";
import { ActionButton } from "./ActionButton";
import { VaultCard } from "./VaultCard";
import "./vaultDetail.css";

export interface VaultHeaderCardProps {
  vault: Vault;
  walletAddress: string | null;
  walletNetwork?: WalletNetwork | null;
  isActive: boolean;
  isVaultActionPending: boolean;
  authResults: Record<VaultAction, VaultActionAuth>;
  onConnectDemo: () => void;
  onActionClick: (action: VaultAction) => void;
}

export function VaultHeaderCard({
  vault,
  walletAddress,
  walletNetwork = null,
  isActive,
  isVaultActionPending,
  authResults,
  onConnectDemo,
  onActionClick,
}: VaultHeaderCardProps) {
  const t = useT();
  const { locale } = useLocale();
  const { exportStatement, isExportLoading, exportError } =
    useVaultStatementExport(vault, walletNetwork);

  return (
    <VaultCard className="vault-card--spaced">
      <div className="vault-header">
        <div>
          <div className="vault-header__title-row">
            <Text role="title" as="h1" className="vault-header__title">
              {vault.name}
            </Text>
            <StatusChip status={vault.status} size="lg" />
          </div>
          <Text role="display" as="div" className="vault-header__amount">
            {formatUsdc(vault.amount, { locale })}{" "}
            <span className="vault-header__currency">{vault.currency}</span>
          </Text>
          <button
            type="button"
            onClick={() => void exportStatement()}
            disabled={isExportLoading}
            className="vault-btn vault-header__statement-btn"
          >
            {isExportLoading
              ? t("vault.detail.generating")
              : t("vault.detail.download")}
          </button>
        </div>

        {!walletAddress ? (
          <div data-testid="vault-connect-cta" className="vault-connect-cta">
            <Text role="caption" as="div" className="vault-connect-cta__hint">
              {t("vault.detail.connect")}
            </Text>
            <div className="vault-connect-cta__actions">
              <WalletConnectButton />
              <button
                type="button"
                onClick={onConnectDemo}
                className="vault-connect-cta__demo-btn"
              >
                {t("vault.detail.demo")}
              </button>
            </div>
          </div>
        ) : (
          <div className="vault-header__actions">
            <Link
              to="/vaults/create"
              state={createVaultPrefillFromVault(vault)}
              className="vault-btn vault-btn--link"
            >
              {t("vault.detail.duplicate")}
            </Link>
            {isActive && (
              <>
                {(vault.status === "pending_validation" ||
                  vault.status === "active") && (
                  <ActionButton
                    label={t("vault.detail.validate")}
                    color="var(--accent)"
                    action="validate_milestone"
                    auth={authResults.validate_milestone}
                    disabled={isVaultActionPending}
                    onClick={() => onActionClick("validate_milestone")}
                  />
                )}
                {!isApiMode() && (
                  <ActionButton
                    label={t("vault.detail.extend")}
                    color="var(--warning)"
                    action="extend_deadline"
                    auth={authResults.extend_deadline}
                    disabled={isVaultActionPending}
                    onClick={() => onActionClick("extend_deadline")}
                  />
                )}
                <ActionButton
                  label={t("vault.detail.cancel")}
                  color="var(--danger)"
                  action="cancel_vault"
                  auth={authResults.cancel_vault}
                  disabled={isVaultActionPending}
                  onClick={() => onActionClick("cancel_vault")}
                />
              </>
            )}
          </div>
        )}
      </div>

      {exportError && (
        <div role="alert" className="vault-alert vault-alert--spaced-top">
          {t("vault.detail.exportError")}
        </div>
      )}
      {walletAddress &&
        isActive &&
        !authResults.extend_deadline.allowed &&
        authResults.extend_deadline.reasons.length > 0 && (
          <Text role="caption" as="p" className="vault-header__notice">
            {t("vault.detail.limited", { reason: formatVaultActionDenyReason(t, authResults.extend_deadline.reasons[0], "extend_deadline") })}
          </Text>
        )}
      {walletAddress && isActive && isApiMode() && (
        <Text role="caption" as="p" className="vault-header__notice">
          {t("vault.detail.apiDeadline")}
        </Text>
      )}
    </VaultCard>
  );
}
