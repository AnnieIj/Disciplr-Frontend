import { describe, expect, it } from "vitest";
import type { ApiVault } from "../api";
import {
  isPendingApiMilestone,
  mapApiMilestoneToValidationTask,
  mapApiVaultsToValidationHistory,
  mapApiVaultsToValidationTasks,
} from "../validationAdapter";
import { formatUsdc } from "../../utils/format";

const vault: ApiVault = {
  id: "vault-1",
  name: "API Vault",
  creator: "GOWNER",
  amount: "5000",
  status: "active",
  startDate: "2026-01-01T00:00:00.000Z",
  endDate: "2026-12-31T00:00:00.000Z",
  verifier: "GVERIFIER",
  successDestination: "GSUCCESS",
  failureDestination: "GFAILURE",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
  milestones: [
    {
      id: "milestone-1",
      title: "Ship release",
      amount: "2500",
      dueDate: "2026-06-01",
      status: "pending",
    },
    {
      id: "milestone-2",
      title: "Completed work",
      amount: "2500",
      dueDate: "2026-05-01",
      status: "completed",
    },
    {
      id: "milestone-3",
      title: "Under review",
      amount: "2500",
      dueDate: "2026-07-01",
      status: "pending_validation",
    },
  ],
};

describe("validationAdapter", () => {
  it("maps a pending API milestone state to a ValidationTask", () => {
    expect(mapApiMilestoneToValidationTask(vault, vault.milestones[0])).toEqual({
      id: "vault-1:milestone-1",
      vaultId: "vault-1",
      milestoneId: "milestone-1",
      vaultName: "API Vault",
      owner: "GOWNER",
      amount: `${formatUsdc("2500")} USDC`,
      deadline: "2026-06-01",
      status: "pending",
      milestone: "Ship release",
      assignedVerifier: "GVERIFIER",
    });
  });

  it("only maps pending milestone states across all vaults", () => {
    const tasks = mapApiVaultsToValidationTasks([vault]);

    expect(tasks.map((task) => task.id)).toEqual([
      "vault-1:milestone-1",
      "vault-1:milestone-3",
    ]);
    expect(isPendingApiMilestone(vault.milestones[1])).toBe(false);
  });

  it("falls back to a generated vault name when the API omits one", () => {
    const task = mapApiMilestoneToValidationTask(
      { ...vault, name: "   " },
      vault.milestones[0],
    );

    expect(task.vaultName).toBe("Vault vault-1");
  });

  describe("mapApiVaultsToValidationHistory", () => {
    const historyVault: ApiVault = {
      ...vault,
      milestones: [
        { id: "m-1", title: "Validated work", amount: "1000", dueDate: "2026-03-01", status: "validated" },
        { id: "m-2", title: "Failed work", amount: "1500", dueDate: "2026-04-01", status: "failed" },
        { id: "m-3", title: "Still pending", amount: "500", dueDate: "2026-05-01", status: "pending" },
      ],
    };

    const activity = [
      {
        id: "act-1",
        type: "validate",
        vaultId: "vault-1",
        hash: "0xvalidate",
        timestamp: new Date("2026-03-02T10:00:00.000Z"),
        memo: "Validated milestone: Validated work",
      },
      {
        id: "act-2",
        type: "redirect",
        vaultId: "vault-1",
        hash: "0xredirect",
        timestamp: new Date("2026-04-02T11:00:00.000Z"),
        memo: "Funds redirected for vault: API Vault",
      },
    ];

    it("returns only milestones verified by the given address with decisions derived from status", () => {
      const result = mapApiVaultsToValidationHistory(
        [historyVault, { ...historyVault, id: "vault-other", verifier: "GOTHER" }],
        activity,
        "GVERIFIER",
      );

      expect(result).toHaveLength(2);
      expect(result.map((task) => task.id)).toEqual(["vault-1:m-2", "vault-1:m-1"]);
      expect(result.find((task) => task.id === "vault-1:m-1")?.status).toBe("approved");
      expect(result.find((task) => task.id === "vault-1:m-2")?.status).toBe("rejected");
    });

    it("joins decision timestamps and transaction hashes from validate/redirect activity", () => {
      const result = mapApiVaultsToValidationHistory([historyVault], activity, "GVERIFIER");
      const approved = result.find((task) => task.id === "vault-1:m-1");
      const rejected = result.find((task) => task.id === "vault-1:m-2");

      expect(approved).toMatchObject({
        decidedAt: "2026-03-02T10:00:00.000Z",
        txHash: "0xvalidate",
        vaultId: "vault-1",
        milestoneId: "m-1",
      });
      expect(rejected).toMatchObject({
        decidedAt: "2026-04-02T11:00:00.000Z",
        txHash: "0xredirect",
      });
    });

    it("returns an empty list for a blank verifier address", () => {
      expect(mapApiVaultsToValidationHistory([historyVault], activity, "  ")).toEqual([]);
    });
  });
});
