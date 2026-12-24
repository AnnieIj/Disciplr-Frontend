import type { TranslateFn, MessageKey } from './index';
import type { VaultAction, VaultActionDenyReason } from '../utils/vaultState';

const ACTION_LABELS: Record<VaultAction, MessageKey> = {
  "validate_milestone": "vault.detail.actionLabel.validate_milestone",
  "extend_deadline": "vault.detail.actionLabel.extend_deadline",
  "cancel_vault": "vault.detail.actionLabel.cancel_vault"
};

export function formatVaultActionDenyReason(t: TranslateFn, reason: VaultActionDenyReason, action: VaultAction): string {
  return t(`vault.detail.deny.${reason}`, { action: t(ACTION_LABELS[action]) });
}
