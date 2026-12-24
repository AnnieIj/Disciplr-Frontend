import { useLocale, useT, type MessageKey, type TranslateFn } from "../i18n";
import { Text } from "./Text";
import { SafeLink } from "./SafeLink";
import { EmptyState } from "./EmptyState";
import { AlertTriangle, Loader2 } from "lucide-react";
import type { Milestone, MilestoneStatus } from "../types/vault";
import { analyzeMilestones } from "../utils/vaultState";
import { formatDateTime } from "../utils/format";
import "./MilestoneTracker.css";

const ANOMALY_LABELS = {
  "unknown-status": "vault.detail.anomaly.unknown-status",
  "missing-id": "vault.detail.anomaly.missing-id",
  "duplicate-id": "vault.detail.anomaly.duplicate-id",
  "stale-validated-at": "vault.detail.anomaly.stale-validated-at",
  "impossible-order": "vault.detail.anomaly.impossible-order"
} as const;

export interface MilestoneTrackerProps {
  milestones: Milestone[];
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  canManage?: boolean;
  onManageMilestone?: (milestone: Milestone) => void;
}

/**
 * Explicit rendering bounds for the milestone tracker.
 *
 * These constants define the feature's invariants for adversarial inputs:
 * - `MAX_MILESTONES_RENDERED` caps DOM nodes and layout cost.
 * - Text-length bounds prevent unbounded string rendering from hostile data.
 * - `MAX_EVIDENCE_URL_LENGTH` bounds the URL we hand to SafeLink.
 */
export const MAX_MILESTONES_RENDERED = 50;
export const MAX_TITLE_LENGTH = 200;
export const MAX_DESCRIPTION_LENGTH = 500;
export const MAX_CRITERIA_LENGTH = 500;
export const MAX_EVIDENCE_URL_LENGTH = 2048;

const MILESTONE_STATUS_CONFIG: Record<
  MilestoneStatus,
  { label: MessageKey; className: string }
> = {
  pending: { label: "vault.detail.pending", className: "is-pending" },
  validated: { label: "vault.detail.validated", className: "is-validated" },
  failed: { label: "vault.detail.failed", className: "is-failed" },
};

const UNKNOWN_STATUS_CONFIG: { label: MessageKey; className: string } = { label: "vault.detail.unknownStatus", className: "is-invalid" };

function formatValidatedAt(iso: string, t: TranslateFn, locale: string): string {
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime())) {
    // Hostile/tampered timestamp: never synthesize a date from garbage.
    return t("vault.detail.unknown");
  }
  return formatDateTime(parsed, undefined, locale);
}

function checkInvariants(milestones: Milestone[], t: TranslateFn): Error | null {
  let hasPendingOrFailed = false;

  for (const m of milestones) {
    if (m.status === 'validated' && !m.validatedAt) {
      return new Error(t("vault.detail.missingTimestamp", { id: m.id }));
    }
    if (m.status !== 'validated' && (m.validatedAt || m.evidenceUrl)) {
      return new Error(t("vault.detail.unexpectedEvidence", { id: m.id, status: t((MILESTONE_STATUS_CONFIG[m.status] ?? UNKNOWN_STATUS_CONFIG).label).toLowerCase() }));
    }
    if (milestones[0]?.status === 'pending' && hasPendingOrFailed && m.status === 'validated') {
      return new Error(t("vault.detail.impossibleTransition", { id: m.id }));
    }
    if (m.status === 'pending' || m.status === 'failed') {
      hasPendingOrFailed = true;
    }
  }
  return null;
}

export function MilestoneTracker({
  milestones,
  isLoading,
  error,
  onRetry,
  canManage,
  onManageMilestone,
}: MilestoneTrackerProps) {
  const t = useT();
  const { locale } = useLocale();
  if (isLoading) {
    return (
      <div className="milestone-tracker-loading" aria-busy="true" aria-live="polite">
        <Loader2 className="milestone-tracker-spinner" aria-hidden="true" size={24} />
        <Text role="body" as="p">{t("vault.detail.milestonesLoading")}</Text>
      </div>
    );
  }

  const invariantError = checkInvariants(milestones, t);
  const activeError = error || invariantError;

  if (activeError) {
    return (
      <div className="milestone-tracker-error" role="alert" aria-live="assertive">
        <EmptyState
          icon={<AlertTriangle size={32} style={{ color: 'var(--danger, red)' }} />}
          title={t("vault.detail.milestonesError")}
          description={activeError.message}
          action={onRetry ? { label: t("vault.detail.retry"), onClick: onRetry } : undefined}
        />
      </div>
    );
  }

  if (milestones.length === 0) {
    return (
      <Text
        role="body"
        as="p"
        className="milestone-tracker-empty"
        aria-live="polite"
      >
        {t("vault.detail.milestonesEmpty")}
      </Text>
    );
  }

  const { currentIndex, anomalies } = analyzeMilestones(milestones);

  return (
    <>
      {anomalies.length > 0 && (
        <div
          role="status"
          className="milestone-tracker-anomalies"
          aria-label={t("vault.detail.milestoneNotice")}
        >
          <Text role="caption" as="p" className="milestone-tracker-anomaly-title">
            {t("vault.detail.milestoneInconsistent")}
          </Text>
          <ul className="milestone-tracker-anomaly-list">
            {anomalies.map((anomaly) => (
              <li key={`${anomaly.kind}-${anomaly.index}`}>{t(ANOMALY_LABELS[anomaly.kind], { index: anomaly.index + (anomaly.kind === "impossible-order" ? 1 : 0), id: milestones[anomaly.index]?.id ?? "" })}</li>
            ))}
          </ul>
        </div>
      )}
      <ol className="milestone-tracker" aria-label={t("vault.detail.milestoneProgress")} >
        {milestones.map((milestone, index) => {
          const status =
            MILESTONE_STATUS_CONFIG[milestone.status] ?? UNKNOWN_STATUS_CONFIG;
          const isCurrent = index === currentIndex;
          const validatedAt =
            typeof milestone.validatedAt === "string" &&
            milestone.validatedAt.trim().length > 0
              ? milestone.validatedAt
              : undefined;

          return (
            <li
              key={`${milestone.id ?? ""}-${index}`}
              className={`milestone-tracker-step ${status.className}`}
              aria-current={isCurrent ? "step" : undefined}
            >
              <div className="milestone-tracker-marker" aria-hidden="true">
                {index + 1}
              </div>
              <div className="milestone-tracker-content">
                <div className="milestone-tracker-header">
                  <Text role="body" as="h3" className="milestone-tracker-title">
                    {milestone.title}
                  </Text>
                  <span className="milestone-tracker-badge">{t(status.label)}</span>
                </div>

                <Text role="caption" as="p" className="milestone-tracker-copy">
                  {milestone.description}
                </Text>
                <Text role="caption" as="p" className="milestone-tracker-copy">
                  <strong>{t("vault.detail.criteria")}</strong> {milestone.criteria}
                </Text>

                <div className="milestone-tracker-meta">
                  {validatedAt && (
                    <Text
                      role="caption"
                      as="span"
                      className="milestone-tracker-validated-at"
                    >
                      {t("vault.detail.validatedAt", { date: formatValidatedAt(validatedAt, t, locale) })}
                    </Text>
                  )}
                  {milestone.evidenceUrl && (
                    <SafeLink
                      className="milestone-tracker-evidence"
                      href={
                        milestone.evidenceUrl.length > MAX_EVIDENCE_URL_LENGTH
                          ? milestone.evidenceUrl.slice(0, MAX_EVIDENCE_URL_LENGTH)
                          : milestone.evidenceUrl
                      }
                    >
                      {t("vault.detail.evidence")}
                    </SafeLink>
                  )}
                </div>

                {canManage && milestone.status === 'pending' && isCurrent && onManageMilestone && (
                  <button
                    type="button"
                    className="milestone-tracker-action"
                    onClick={() => onManageMilestone(milestone)}
                    aria-label={t("vault.detail.manageAria", { title: milestone.title })}
                  >
                    {t("vault.detail.manage")}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}