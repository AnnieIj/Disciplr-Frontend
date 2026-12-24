import { useT } from "../../i18n";
import { formatVaultActionDenyReason } from "../../i18n/vaultDetail";
import { Text } from "../Text";
import type { VaultAction, VaultActionAuth } from "../../utils/vaultState";
import "./vaultDetail.css";

export interface ActionButtonProps {
  label: string;
  action: VaultAction;
  color: string;
  auth: VaultActionAuth;
  disabled?: boolean;
  onClick: () => void;
}

export function ActionButton({
  label,
  action,
  color,
  auth,
  disabled = false,
  onClick,
}: ActionButtonProps) {
  const t = useT();
  const isDisabled = !auth.allowed || disabled;

  return (
    <span className="vault-action-button">
      <button
        type="button"
        className={isDisabled ? "vault-btn vault-btn--disabled" : "vault-btn"}
        style={{ borderColor: color, color }}
        onClick={onClick}
        disabled={isDisabled}
        aria-disabled={isDisabled}
      >
        {label}
      </button>
      {!auth.allowed && auth.reasons.length > 0 && (
        <Text role="caption" as="span" className="vault-action-button__reason">
          {formatVaultActionDenyReason(t, auth.reasons[0], action)}
        </Text>
      )}
    </span>
  );
}
