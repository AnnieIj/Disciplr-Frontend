import type { ApiMilestone, ApiVault } from "./api";
import type { ValidationTask } from "../Zustand/Store";
import { formatUsdc } from "../utils/format";

const PENDING_MILESTONE_STATUSES = new Set([
  "pending",
  "pending_validation",
  "submitted",
  "in_review",
]);

const APPROVED_MILESTONE_STATUSES = new Set(["validated", "completed"]);
const REJECTED_MILESTONE_STATUSES = new Set(["failed", "rejected"]);

export interface HistoryActivityRecord {
  id: string;
  type: string;
  vaultId?: string;
  hash: string;
  timestamp: Date | string;
  memo?: string;
}

export function isPendingApiMilestone(milestone: ApiMilestone): boolean {
  return PENDING_MILESTONE_STATUSES.has(milestone.status.trim().toLowerCase());
}

export function mapApiMilestoneToValidationTask(
  vault: ApiVault,
  milestone: ApiMilestone,
): ValidationTask {
  let amount = milestone.amount;
  try {
    amount = formatUsdc(milestone.amount);
  } catch {
    amount = milestone.amount;
  }
  return {
    id: `${vault.id}:${milestone.id}`,
    vaultId: vault.id,
    milestoneId: milestone.id,
    vaultName: vault.name?.trim() || `Vault ${vault.id}`,
    owner: vault.creator,
    amount: `${amount} USDC`,
    deadline: milestone.dueDate,
    status: "pending",
    milestone: milestone.title,
    ...(vault.verifier ? { assignedVerifier: vault.verifier } : {}),
  };
}

export function mapApiVaultsToValidationTasks(vaults: ApiVault[]): ValidationTask[] {
  return vaults.flatMap((vault) =>
    vault.milestones
      .filter(isPendingApiMilestone)
      .map((milestone) => mapApiMilestoneToValidationTask(vault, milestone)),
  );
}

function historyDecision(milestone: ApiMilestone): "approved" | "rejected" | null {
  const status = milestone.status.trim().toLowerCase();
  if (APPROVED_MILESTONE_STATUSES.has(status)) return "approved";
  if (REJECTED_MILESTONE_STATUSES.has(status)) return "rejected";
  return null;
}

function activityTimestamp(activity: HistoryActivityRecord): number {
  const time = activity.timestamp instanceof Date
    ? activity.timestamp.getTime()
    : new Date(activity.timestamp).getTime();
  return Number.isFinite(time) ? time : 0;
}

function isoActivityTimestamp(activity: HistoryActivityRecord): string {
  const time = activityTimestamp(activity);
  return time > 0 ? new Date(time).toISOString() : "";
}

/**
 * Derive a verifier's decision history from API vaults and activity records.
 *
 * Only vaults assigned to `verifier` are included. Milestones already
 * decided (validated/completed or failed/rejected) become history entries,
 * joined with the matching validate/redirect activity for the decision
 * timestamp and transaction hash.
 */
export function mapApiVaultsToValidationHistory(
  vaults: ApiVault[],
  activity: HistoryActivityRecord[],
  verifier: string,
): ValidationTask[] {
  const address = verifier?.trim();
  if (!address) return [];

  const usedActivityIds = new Set<string>();
  const tasks: ValidationTask[] = [];

  for (const vault of vaults) {
    if ((vault.verifier ?? "").trim() !== address) continue;

    for (const milestone of vault.milestones) {
      const status = historyDecision(milestone);
      if (!status) continue;

      const expectedType = status === "approved" ? "validate" : "redirect";
      const candidates = activity
        .filter(
          (record) =>
            record.vaultId === vault.id &&
            record.type.trim().toLowerCase() === expectedType &&
            !usedActivityIds.has(record.id),
        )
        .sort((a, b) => activityTimestamp(a) - activityTimestamp(b));

      const title = milestone.title.trim().toLowerCase();
      const match =
        candidates.find((record) =>
          (record.memo ?? "").toLowerCase().includes(title),
        ) ??
        candidates[0];

      if (match) usedActivityIds.add(match.id);

      const base = mapApiMilestoneToValidationTask(vault, milestone);
      const decidedAt = match ? isoActivityTimestamp(match) : "";

      tasks.push({
        ...base,
        status,
        ...(decidedAt ? { decidedAt } : {}),
        ...(match?.hash ? { txHash: match.hash } : {}),
      });
    }
  }

  return tasks.sort((a, b) => {
    const aTime = a.decidedAt ? new Date(a.decidedAt).getTime() : 0;
    const bTime = b.decidedAt ? new Date(b.decidedAt).getTime() : 0;
    return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
  });
}
