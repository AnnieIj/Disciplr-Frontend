/**
 * Tests for the bulk verification path in useVerifierStore.
 *
 * These cover:
 *  - 230 IDs produce three sequential bulk calls (100 / 100 / 30)
 *  - Two failed items in one chunk roll back only those two
 *  - A network rejection for a chunk marks every item in that chunk failed
 *    and rolls them back
 *  - Single-item approvals still use the per-item endpoint, not bulk
 *  - bulkProgress is set during and cleared after a chunked run
 *  - Notes are trimmed to MAX_BATCH_NOTES_LENGTH before sending
 *  - Offline mode never touches the bulk endpoint
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BulkVerificationItem, BulkVerificationItemResult } from "../../services/api";
import { MAX_BATCH_NOTES_LENGTH } from "../../utils/batchNotes";

// ── Mocks ─────────────────────────────────────────────────────────────────────

const {
  mockSubmitValidation,
  mockSubmitBulkVerifications,
  mockListPendingValidations,
  mockGetMilestoneApprovalStatus,
  mockSubmitMilestoneApproval,
} = vi.hoisted(() => ({
  mockSubmitValidation:         vi.fn(),
  mockSubmitBulkVerifications:  vi.fn(),
  mockListPendingValidations:   vi.fn(),
  mockGetMilestoneApprovalStatus: vi.fn(),
  mockSubmitMilestoneApproval:  vi.fn(),
}));

vi.mock("../../services/vaultService", () => ({
  submitValidation:              mockSubmitValidation,
  listPendingValidations:        mockListPendingValidations,
  listValidationHistory:         vi.fn().mockResolvedValue([]),
  invalidateValidationHistoryCache: vi.fn(),
  getMilestoneApprovalStatus:    mockGetMilestoneApprovalStatus,
  submitMilestoneApproval:       mockSubmitMilestoneApproval,
}));

vi.mock("../../services/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../services/api")>();
  return {
    ...actual,
    apiSubmitBulkVerifications: (
      items: BulkVerificationItem[],
      sleep?: (ms: number) => Promise<void>,
    ) => mockSubmitBulkVerifications(items, sleep),
  };
});

// ── Imports after mocks ───────────────────────────────────────────────────────

import {
  useVerifierStore,
  type ValidationTask,
  __setDecisionUndoMsForTests,
} from "../Store";
import { __resetSessionForTests, __setSessionForTests } from "../sessionBoundary";

// ── Helpers ───────────────────────────────────────────────────────────────────

const task = (id: string, extra: Partial<ValidationTask> = {}): ValidationTask => ({
  id,
  vaultName: `Vault ${id}`,
  owner:     "0xowner",
  amount:    "1,000 USDC",
  deadline:  "2026-06-01",
  status:    "pending",
  milestone: `Milestone ${id}`,
  vaultId:     `vault-${id}`,
  milestoneId: `m-${id}`,
  ...extra,
});

/** Build N tasks with sequential IDs. */
const nTasks = (n: number, prefix = "t") =>
  Array.from({ length: n }, (_, i) => task(`${prefix}${i + 1}`));

/** Default success response for a list of items. */
const bulkOk = (items: BulkVerificationItem[]): BulkVerificationItemResult[] =>
  items.map((item) => ({ milestoneId: item.milestoneId, ok: true }));

// ── Setup / teardown ──────────────────────────────────────────────────────────

describe("useVerifierStore – bulk submission path", () => {
  beforeEach(() => {
    __setDecisionUndoMsForTests(0);
    vi.stubEnv("VITE_API", "https://api.test/api");
    __resetSessionForTests();
    __setSessionForTests({ address: "GVERIFIER", network: "TESTNET" });
    mockSubmitValidation.mockResolvedValue(undefined);
    mockSubmitBulkVerifications.mockImplementation(bulkOk);
    mockListPendingValidations.mockResolvedValue([]);
    mockGetMilestoneApprovalStatus.mockResolvedValue({
      approvedCount: 0, approvalThreshold: 1, isApproved: false, approvals: [],
    });
    mockSubmitMilestoneApproval.mockResolvedValue({ alreadyApproved: false });
  });

  afterEach(() => {
    __setDecisionUndoMsForTests(null);
    __resetSessionForTests();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  // ── Chunking ────────────────────────────────────────────────────────────────

  it("sends 230 IDs as three sequential bulk calls: 100 / 100 / 30", async () => {
    const tasks = nTasks(230);
    useVerifierStore.setState({ pendingValidations: tasks, validationHistory: [] });

    // Track the item counts of each call.
    const callCounts: number[] = [];
    mockSubmitBulkVerifications.mockImplementation(
      (items: BulkVerificationItem[]) => {
        callCounts.push(items.length);
        return bulkOk(items);
      },
    );

    const outcomes = await useVerifierStore.getState().batchApprove(
      tasks.map((t) => t.id),
    );

    // Three sequential calls, NOT concurrent.
    expect(callCounts).toEqual([100, 100, 30]);
    expect(outcomes).toHaveLength(230);
    expect(outcomes.every((o) => o.ok)).toBe(true);

    // Log count only — verify we didn't accidentally leak any id strings.
    // (The mock receives items but we just check lengths here.)
  });

  it("calls the bulk endpoint with the correct item shape", async () => {
    useVerifierStore.setState({
      pendingValidations: [
        task("x", { vaultId: "v-x", milestoneId: "m-x", assignedVerifier: "GVERIFIER" }),
        task("y", { vaultId: "v-y", milestoneId: "m-y" }),
      ],
      validationHistory: [],
    });
    mockSubmitBulkVerifications.mockImplementation(bulkOk);

    await useVerifierStore.getState().batchApprove(["x", "y"], "great work");

    expect(mockSubmitBulkVerifications).toHaveBeenCalledTimes(1);
    const [items] = mockSubmitBulkVerifications.mock.calls[0] as [BulkVerificationItem[]];
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      vaultId:     "v-x",
      milestoneId: "m-x",
      decision:    "approve",
      notes:       "great work",
      verifier:    "GVERIFIER",
    });
    expect(items[1]).toMatchObject({
      vaultId:     "v-y",
      milestoneId: "m-y",
      decision:    "approve",
      notes:       "great work",
    });
  });

  // ── Partial rollback ────────────────────────────────────────────────────────

  it("rolls back only the two failed items and keeps the rest in history", async () => {
    useVerifierStore.setState({
      pendingValidations: [
        task("a"), task("b"), task("c"), task("d"),
      ],
      validationHistory: [],
    });

    mockSubmitBulkVerifications.mockResolvedValueOnce([
      { milestoneId: "m-a", ok: true },
      { milestoneId: "m-b", ok: false, error: "HTTP 409 Conflict" },
      { milestoneId: "m-c", ok: true },
      { milestoneId: "m-d", ok: false, error: "HTTP 503 Service Unavailable" },
    ] satisfies BulkVerificationItemResult[]);

    const outcomes = await useVerifierStore.getState().batchApprove(
      ["a", "b", "c", "d"],
    );

    // Outcomes reflect per-item results.
    expect(outcomes).toEqual([
      { id: "a", ok: true },
      { id: "b", ok: false, error: "HTTP 409 Conflict" },
      { id: "c", ok: true },
      { id: "d", ok: false, error: "HTTP 503 Service Unavailable" },
    ]);

    const state = useVerifierStore.getState();
    // b and d rolled back to pending queue.
    expect(state.pendingValidations.map((t) => t.id).sort()).toEqual(["b", "d"]);
    expect(state.pendingValidations.find((t) => t.id === "b")).toMatchObject({
      status: "pending",
      decidedAt: undefined,
    });
    // a and c remain in history.
    expect(state.validationHistory.map((t) => t.id).sort()).toEqual(["a", "c"]);
  });

  // ── Chunk network failure ───────────────────────────────────────────────────

  it("marks every item in a failed chunk as failed and rolls them all back", async () => {
    const tasks = nTasks(5, "f");
    useVerifierStore.setState({ pendingValidations: tasks, validationHistory: [] });

    mockSubmitBulkVerifications.mockRejectedValue(new Error("Network timeout"));

    const outcomes = await useVerifierStore.getState().batchApprove(
      tasks.map((t) => t.id),
    );

    expect(outcomes).toHaveLength(5);
    expect(outcomes.every((o) => !o.ok)).toBe(true);
    expect(outcomes[0].error).toMatch(/Network timeout/);

    const state = useVerifierStore.getState();
    // All 5 tasks rolled back.
    expect(state.pendingValidations.map((t) => t.id).sort()).toEqual(
      tasks.map((t) => t.id).sort(),
    );
    expect(state.validationHistory).toHaveLength(0);
  });

  it("rolls back only the chunk that failed when two chunks are sent", async () => {
    // 150 tasks → chunk 1 (100 items) succeeds, chunk 2 (50 items) fails.
    const tasks = nTasks(150, "g");
    useVerifierStore.setState({ pendingValidations: tasks, validationHistory: [] });

    mockSubmitBulkVerifications
      .mockImplementationOnce(bulkOk)
      .mockRejectedValueOnce(new Error("API error on chunk 2"));

    const outcomes = await useVerifierStore.getState().batchApprove(
      tasks.map((t) => t.id),
    );

    expect(outcomes).toHaveLength(150);

    const successes = outcomes.filter((o) => o.ok);
    const failures  = outcomes.filter((o) => !o.ok);
    expect(successes).toHaveLength(100);
    expect(failures).toHaveLength(50);

    const state = useVerifierStore.getState();
    // Chunk 2 tasks (indices 100-149) rolled back.
    expect(state.pendingValidations).toHaveLength(50);
    expect(state.validationHistory).toHaveLength(100);
  });

  // ── Single-item still uses per-item endpoint ────────────────────────────────

  it("uses the per-item endpoint (not bulk) for a single-item batch", async () => {
    useVerifierStore.setState({
      pendingValidations: [task("solo", { vaultId: "v-solo", milestoneId: "m-solo" })],
      validationHistory: [],
    });
    mockSubmitValidation.mockResolvedValue(undefined);

    const outcomes = await useVerifierStore.getState().batchApprove(["solo"], "note");

    expect(outcomes).toEqual([{ id: "solo", ok: true }]);
    expect(mockSubmitValidation).toHaveBeenCalledTimes(1);
    expect(mockSubmitBulkVerifications).not.toHaveBeenCalled();
  });

  // ── bulkProgress ────────────────────────────────────────────────────────────

  it("sets bulkProgress during chunked submission and clears it on completion", async () => {
    const tasks = nTasks(150, "p");
    useVerifierStore.setState({ pendingValidations: tasks, validationHistory: [] });

    const progressSnapshots: Array<{ done: number; total: number } | null> = [];

    mockSubmitBulkVerifications.mockImplementation(
      async (items: BulkVerificationItem[]) => {
        // Capture progress at the moment each chunk is processed.
        progressSnapshots.push(useVerifierStore.getState().bulkProgress);
        return bulkOk(items);
      },
    );

    expect(useVerifierStore.getState().bulkProgress).toBeNull();

    await useVerifierStore.getState().batchApprove(tasks.map((t) => t.id));

    // Progress was non-null during both chunks.
    expect(progressSnapshots[0]).toEqual({ done: 0, total: 2 });
    expect(progressSnapshots[1]).toEqual({ done: 1, total: 2 });

    // Cleared after completion.
    expect(useVerifierStore.getState().bulkProgress).toBeNull();
  });

  it("clears bulkProgress even when a chunk throws", async () => {
    const tasks = nTasks(5, "err");
    useVerifierStore.setState({ pendingValidations: tasks, validationHistory: [] });

    mockSubmitBulkVerifications.mockRejectedValue(new Error("fail"));

    await useVerifierStore.getState().batchApprove(tasks.map((t) => t.id));

    expect(useVerifierStore.getState().bulkProgress).toBeNull();
  });

  // ── Notes trimming ──────────────────────────────────────────────────────────

  it("trims notes to MAX_BATCH_NOTES_LENGTH before sending to bulk endpoint", async () => {
    useVerifierStore.setState({
      pendingValidations: [task("n1"), task("n2")],
      validationHistory: [],
    });
    mockSubmitBulkVerifications.mockImplementation(bulkOk);

    const longNotes = "x".repeat(MAX_BATCH_NOTES_LENGTH + 500);
    await useVerifierStore.getState().batchApprove(["n1", "n2"], longNotes);

    const [items] = mockSubmitBulkVerifications.mock.calls[0] as [BulkVerificationItem[]];
    for (const item of items) {
      expect(item.notes).toHaveLength(MAX_BATCH_NOTES_LENGTH);
    }
  });

  // ── Offline mode ─────────────────────────────────────────────────────────────

  it("does not call the bulk endpoint in offline mode", async () => {
    vi.stubEnv("VITE_API", "");
    useVerifierStore.setState({
      pendingValidations: [task("off1"), task("off2")],
      validationHistory: [],
    });

    await useVerifierStore.getState().batchApprove(["off1", "off2"]);

    expect(mockSubmitBulkVerifications).not.toHaveBeenCalled();
    expect(mockSubmitValidation).not.toHaveBeenCalled();
    expect(useVerifierStore.getState().validationHistory.map((t) => t.id).sort())
      .toEqual(["off1", "off2"]);
  });
});
