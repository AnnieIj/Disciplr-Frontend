import React from "react";
import { Tooltip } from "./Tooltip";
import { logger } from "../utils/logger";
import { useT, type MessageKey } from "../i18n";
import type { VaultStatus } from "../types/vault";

export type ChipStatus = VaultStatus | "approved" | "rejected";

export interface StatusChipProps {
  status: ChipStatus;
  label?: string;
  /** Optional extra description shown in a tooltip (e.g. full status explanation). */
  tooltip?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const STATUS_CONFIG: Record<
  ChipStatus,
  { labelKey: MessageKey; descriptionKey: MessageKey; color: string; bg: string }
> = {
  active: {
    labelKey: "status.active",
    descriptionKey: "status.activeDescription",
    color: "var(--accent)",
    bg: "var(--accent-transparent)",
  },
  completed: {
    labelKey: "status.completed",
    descriptionKey: "status.completedDescription",
    color: "var(--success-text)",
    bg: "color-mix(in srgb, var(--success) 10%, transparent)",
  },
  failed: {
    labelKey: "status.failed",
    descriptionKey: "status.failedDescription",
    color: "var(--danger)",
    bg: "color-mix(in srgb, var(--danger) 10%, transparent)",
  },
  cancelled: {
    labelKey: "status.cancelled",
    descriptionKey: "status.cancelledDescription",
    color: "var(--muted)",
    bg: "color-mix(in srgb, var(--muted) 10%, transparent)",
  },
  pending_validation: {
    labelKey: "status.pendingValidation",
    descriptionKey: "status.pendingValidationDescription",
    color: "var(--warning-text)",
    bg: "color-mix(in srgb, var(--warning) 10%, transparent)",
  },
  approved: {
    labelKey: "status.approved",
    descriptionKey: "status.approvedDescription",
    color: "var(--success-text)",
    bg: "color-mix(in srgb, var(--success) 10%, transparent)",
  },
  rejected: {
    labelKey: "status.rejected",
    descriptionKey: "status.rejectedDescription",
    color: "var(--danger)",
    bg: "color-mix(in srgb, var(--danger) 10%, transparent)",
  },
};

const VAULT_STATUS_LABEL_KEYS: Record<VaultStatus, MessageKey> = {
  active: "status.active",
  pending_validation: "status.pendingValidation",
  completed: "status.completed",
  failed: "status.failed",
  cancelled: "status.cancelled",
};

function isKnownStatus(status: string): status is ChipStatus {
  return Object.prototype.hasOwnProperty.call(STATUS_CONFIG, status);
}

function isVaultStatus(status: string): status is VaultStatus {
  return Object.prototype.hasOwnProperty.call(VAULT_STATUS_LABEL_KEYS, status);
}

function translateStatus(status: string, t: ReturnType<typeof useT>): string {
  if (isVaultStatus(status)) {
    return t(VAULT_STATUS_LABEL_KEYS[status]);
  }
  if (status === "approved" || status === "rejected") {
    return t(STATUS_CONFIG[status].labelKey);
  }
  return t("status.unknown");
}

/** Return the localized label for a vault status, or a neutral label if unknown. */
export function useStatusLabel(status: string): string {
  const t = useT();
  return translateStatus(status, t);
}

const SIZE_STYLES = {
  sm: { padding: "2px 8px", fontSize: "11px" },
  md: { padding: "2px 10px", fontSize: "12px" },
  lg: { padding: "4px 12px", fontSize: "14px" },
};

/**
 * Renders an accessible status chip badge with semantic styling.
 *
 * @param props Component properties including status, optional label override,
 * tooltip, size, and className.
 * @returns An accessible badge element wrapped in a Tooltip.
 */
export const StatusChip: React.FC<StatusChipProps> = ({
  status,
  label,
  tooltip,
  size = "md",
  className = "",
}) => {
  const t = useT();
  const isKnown = status !== "" && isKnownStatus(status);

  if (!isKnown) {
    logger.warn(`Unrecognized status encountered in StatusChip: "${String(status)}"`);
  }

  const config = isKnownStatus(status)
    ? STATUS_CONFIG[status]
    : {
        labelKey: "status.unknown" as const,
        descriptionKey: "status.unknownDescription" as const,
        color: "var(--muted)",
        bg: "color-mix(in srgb, var(--muted) 10%, transparent)",
      };

  const sizeStyle = SIZE_STYLES[size];
  const displayLabel = label ?? translateStatus(status, t);
  const tooltipContent = tooltip ?? t(config.descriptionKey);
  const shouldBeFocusable = tooltip !== undefined;

  const chip = (
    <span
      className={`status-chip ${className}`.trim()}
      style={{
        background: config.bg,
        color: config.color,
        border: `1px solid ${config.color}`,
        borderRadius: "var(--radius-full)",
        fontWeight: 600,
        whiteSpace: "nowrap",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "default",
        ...sizeStyle,
      }}
      aria-label={displayLabel}
      {...(shouldBeFocusable && { tabIndex: 0 })}
    >
      {displayLabel}
    </span>
  );

  return (
    <Tooltip content={tooltipContent} position="top">
      {chip}
    </Tooltip>
  );
};
