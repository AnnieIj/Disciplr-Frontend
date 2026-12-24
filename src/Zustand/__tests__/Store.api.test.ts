import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockSubmitValidation,
  mockListPendingValidations,
  mockGetMilestoneApprovalStatus,
  mockSubmitMilestoneApproval,
  mockSubmitBulkVerifications,
  mockListValidationHistory,
  mockInvalidateValidationHistoryCache,
} = vi.hoisted(() => ({
  mockSubmitValidation: vi.fn(),
  mockListPendingValidations: vi.fn(),
  mockListValidationHistory: vi.fn(),
  mockInvalidateValidationHistoryCache: vi.fn(),
  mockGetMilestoneApprovalStatus: vi.fn(),
  mockSubmitMilestoneApproval: vi.fn(),
  mockSubmitBulkVerifications: vi.fn(),
}));

vi.mock("../../services/vaultService", () => ({
  submitValidation: mockSubmitValidation,
  listPendingValidations: mockListPendingValidations,
  listValidationHistory: mockListValidationHistory,
  invalidateValidationHistoryCache: mockInvalidateValidationHistoryCache,
  getMilestoneApprovalStatus: mockGetMilestoneApprovalStatus,
  submitMilestoneApproval: mockSubmitMilestoneApproval,
}));

vi.mock("../../services/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../services/api")>();
  return {
    ...actual,
    apiSubmitBulkVerifications: mockSubmitBulkVerifications,
  };
});

import {
  getInitialVerifierQueueState,
  useVerifierStore,
  type ValidationTask,
  __setDecisionUndoMsForTests,
} from "../Store";
import { initialPending } from "../../fixtures/validations";
import { __resetSessionForTests, __setSessionForTests } from "../sessionBoundary";

const task = (id: string, extra: Partial<ValidationTask> = {}): ValidationTask => ({
  id,
  vaultName: `Vault ${id}`,
  owner: "0xowner",
  amount: "1,000 USDC",
  deadline: "2026-06-01",
  status: "pending",
  milestone: `Milestone ${id}`,
  ...extra,
});

describe("verifier store — API mode", () => {
  beforeEach(() => {
    // These tests assert immediate submission; the undo window itself is
    // covered in Store.undo.test.tsx.
    __setDecisionUndoMsForTests(0);
    vi.stubEnv("VITE_API", "https://api.test/api");
    mockSubmitValidation.mockReset();
    mockListPendingValidations.mockReset();
    mockListValidationHistory.mockReset();
    mockInvalidateValidationHistoryCache.mockReset();
    mockGetMilestoneApprovalStatus.mockReset();
    mockSubmitMilestoneApproval.mockReset();
    mockSubmitBulkVerifications.mockReset();
    mockSubmitValidation.mockResolvedValue(undefined);
    mockListPendingValidations.mockResolvedValue([]);
    mockListValidationHistory.mockResolvedValue([]);
    // Bulk: default to per-item success (tests that use bulk set their own mock)
    mockSubmitBulkVerifications.mockImplementation(
      (items: { milestoneId: string }[]) =>
        Promise.resolve(items.map((item) => ({ milestoneId: item.milestoneId, ok: true }))),
    );
    __resetSessionForTests();
    mockGetMilestoneApprovalStatus.mockResolvedValue({
      approvedCount: 0,
      approvalThreshold: 1,
      isApproved: false,
      approvals: [],
    });
    mockSubmitMilestoneApproval.mockResolvedValue({ alreadyApproved: false });
    useVerifierStore.setState({
      pendingDecisions: {},
      pendingValidations: [
        task("a", { vaultId: "vault-a", milestoneId: "m-a" }),
        task("b", { vaultId: "vault-b", milestoneId: "m-b" }),
        task("c", { vaultId: "vault-c", milestoneId: "m-c" }),
      ],
      validationHistory: [],
    });
  });

  afterEach(() => {
    __setDecisionUndoMsForTests(null);
    __resetSessionForTests();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("starts with empty history in API mode (no fixture flash)", async () => {
    vi.resetModules();
    const fresh = await import("../Store");

    expect(fresh.useVerifierStore.getState().validationHistory).toEqual([]);
    expect(fresh.useVerifierStore.getState().historyStatus).toBe("idle");
  });

  it("loads history for the connected wallet and deduplicates local decisions", async () => {
    __setSessionForTests({ address: "GVERIFIER", network: "TESTNET" });
    useVerifierStore.setState({
      validationHistory: [
        task("vault-1:m-1", { status: "approved", notes: "local note", decidedAt: "2026-03-02T09:00:00.000Z" }),
      ],
    });
    mockListValidationHistory.mockResolvedValueOnce([
      task("vault-1:m-1", {
        status: "approved",
        decidedAt: "2026-03-02T10:00:00.000Z",
        txHash: "0xvalidate",
      }),
      task("vault-1:m-2", { status: "rejected", decidedAt: "2026-04-02T11:00:00.000Z" }),
    ]);

    await useVerifierStore.getState().loadHistory();

    expect(mockListValidationHistory).toHaveBeenCalledWith("GVERIFIER", undefined);
    const state = useVerifierStore.getState();
    expect(state.historyStatus).toBe("ready");
    expect(state.validationHistory).toHaveLength(2);
    expect(state.validationHistory[0]).toMatchObject({
      id: "vault-1:m-1",
      notes: "local note",
      txHash: "0xvalidate",
    });
  });

  it("stores an error when history loading fails", async () => {
    __setSessionForTests({ address: "GVERIFIER", network: "TESTNET" });
    mockListValidationHistory.mockRejectedValueOnce(new Error("history unavailable"));

    await useVerifierStore.getState().loadHistory();

    const state = useVerifierStore.getState();
    expect(state.historyStatus).toBe("error");
    expect(state.historyError).toBe("history unavailable");
  });

  it("clears history when the connected wallet changes", async () => {
    __setSessionForTests({ address: "GVERIFIER", network: "TESTNET" });
    useVerifierStore.setState({
      validationHistory: [task("vault-1:m-1", { status: "approved" })],
      historyStatus: "ready",
    });

    __setSessionForTests({ address: "GOTHER", network: "TESTNET" });

    expect(useVerifierStore.getState().validationHistory).toEqual([]);
    expect(useVerifierStore.getState().historyStatus).toBe("idle");
  });

  it("invalidates cached history after submitting decisions", async () => {
    __setSessionForTests({ address: "GVERIFIER", network: "TESTNET" });

    await useVerifierStore.getState().batchApprove(["a"], "note");

    expect(mockInvalidateValidationHistoryCache).toHaveBeenCalledWith("GVERIFIER");
  });

  it("loads the queue from the API and honours force", async () => {
    mockListPendingValidations
      .mockResolvedValueOnce([task("api-1")])
      .mockResolvedValueOnce([task("api-2")]);

    await useVerifierStore.getState().loadQueue();
    expect(mockListPendingValidations).toHaveBeenLastCalledWith(undefined);
    expect(useVerifierStore.getState().pendingValidations.map((item) => item.id)).toEqual(["api-1"]);

    await useVerifierStore.getState().loadQueue({ force: true });
    expect(mockListPendingValidations).toHaveBeenLastCalledWith({ force: true });
    expect(useVerifierStore.getState().pendingValidations.map((item) => item.id)).toEqual(["api-2"]);
  });

  it("returns per-item outcomes and rolls back only failed batch decisions", async () => {
    mockSubmitBulkVerifications.mockResolvedValueOnce([
      { milestoneId: "m-a", ok: true },
      { milestoneId: "m-b", ok: false, error: "HTTP 409 Conflict" },
    ]);

    const outcomes = await useVerifierStore.getState().batchApprove(["a", "b"], "note");

    expect(outcomes).toEqual([
      { id: "a", ok: true },
      { id: "b", ok: false, error: "HTTP 409 Conflict" },
    ]);
    const state = useVerifierStore.getState();
    expect(state.pendingValidations.map((item) => item.id)).toEqual(["b", "c"]);
    expect(state.pendingValidations[0]).toMatchObject({ id: "b", status: "pending" });
    expect(state.pendingValidations[0].decidedAt).toBeUndefined();
    expect(state.validationHistory.map((item) => item.id)).toEqual(["a"]);
    // Bulk was called once; the per-item endpoint was NOT called.
    expect(mockSubmitBulkVerifications).toHaveBeenCalledTimes(1);
    expect(mockSubmitValidation).not.toHaveBeenCalled();
    const [items] = mockSubmitBulkVerifications.mock.calls[0] as [{ vaultId: string; milestoneId: string; decision: string; notes: string }[]];
    expect(items[0]).toMatchObject({
      vaultId:     "vault-a",
      milestoneId: "m-a",
      decision:    "approve",
      notes:       "note",
    });
  });

  it("throws and restores state when a single decision fails", async () => {
    mockSubmitValidation.mockRejectedValueOnce(new Error("network down"));

    await expect(useVerifierStore.getState().approveValidation("a", "note")).rejects.toThrow(
      "network down",
    );

    const state = useVerifierStore.getState();
    expect(state.pendingValidations.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(state.validationHistory).toEqual([]);
  });

  it("does not submit a task twice for concurrent confirm clicks", async () => {
    let resolveSubmit!: () => void;
    mockSubmitValidation.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveSubmit = resolve;
        }),
    );
    useVerifierStore.setState({ pendingValidations: [task("a")], validationHistory: [] });

    const first = useVerifierStore.getState().approveValidation("a", "note");
    const second = useVerifierStore.getState().approveValidation("a", "note");

    await vi.waitFor(() => expect(mockSubmitValidation).toHaveBeenCalledTimes(1));
    resolveSubmit();
    await Promise.all([first, second]);
    expect(useVerifierStore.getState().validationHistory.map((item) => item.id)).toEqual(["a"]);
  });

  it("ignores a queued task that is already in history after recovery reload", async () => {
    useVerifierStore.setState({
      pendingDecisions: {},
      pendingValidations: [task("a", { vaultId: "vault-a", milestoneId: "m-a" })],
      validationHistory: [task("a", { status: "approved" })],
    });

    const outcomes = await useVerifierStore.getState().batchApprove(["a"], "note");

    expect(outcomes).toEqual([]);
    expect(mockSubmitValidation).not.toHaveBeenCalled();
    expect(useVerifierStore.getState().validationHistory).toHaveLength(1);
  });

  it("routes approvals through /approve when the threshold is greater than 1", async () => {
    useVerifierStore.setState({
      pendingValidations: [task("a", { vaultId: "vault-a", milestoneId: "m-a", assignedVerifier: "GVERIFIER" })],
      validationHistory: [],
    });
    mockGetMilestoneApprovalStatus.mockResolvedValueOnce({
      approvedCount: 1,
      approvalThreshold: 3,
      isApproved: false,
      approvals: ["GOTHER"],
    });

    const outcomes = await useVerifierStore.getState().batchApprove(["a"], "note");

    expect(outcomes).toEqual([{ id: "a", ok: true }]);
    expect(mockSubmitMilestoneApproval).toHaveBeenCalledWith({
      vaultId: "vault-a",
      milestoneId: "m-a",
      verifier: "GVERIFIER",
    });
    expect(mockSubmitValidation).not.toHaveBeenCalled();
  });

  it("keeps the /validate path when the threshold is 1", async () => {
    useVerifierStore.setState({
      pendingValidations: [task("a", { vaultId: "vault-a", milestoneId: "m-a" })],
      validationHistory: [],
    });
    mockGetMilestoneApprovalStatus.mockResolvedValueOnce({
      approvedCount: 0,
      approvalThreshold: 1,
      isApproved: false,
      approvals: [],
    });

    await useVerifierStore.getState().batchApprove(["a"], "note");

    expect(mockSubmitValidation).toHaveBeenCalledTimes(1);
    expect(mockSubmitMilestoneApproval).not.toHaveBeenCalled();
  });

  it("returns an informational message for an already-approved 409 response", async () => {
    useVerifierStore.setState({
      pendingValidations: [task("a", { vaultId: "vault-a", milestoneId: "m-a" })],
      validationHistory: [],
    });
    mockGetMilestoneApprovalStatus.mockResolvedValueOnce({
      approvedCount: 1,
      approvalThreshold: 3,
      isApproved: false,
      approvals: ["GOTHER"],
    });
    mockSubmitMilestoneApproval.mockResolvedValueOnce({ alreadyApproved: true });

    const info = await useVerifierStore.getState().approveValidation("a", "note");

    expect(info).toMatch(/already approved/i);
    expect(useVerifierStore.getState().validationHistory.map((item) => item.id)).toEqual(["a"]);
  });

  it("keeps the synchronous fixture behaviour when the API is unset", async () => {
    vi.stubEnv("VITE_API", "");

    await useVerifierStore.getState().batchApprove(["a"], "offline");

    expect(mockSubmitValidation).not.toHaveBeenCalled();
    expect(useVerifierStore.getState().validationHistory.map((item) => item.id)).toEqual(["a"]);
  });

  it("initialises queue empty with idle status in API mode and fixtures with ready status offline", () => {
    vi.stubEnv("VITE_API", "https://api.test/api");
    expect(getInitialVerifierQueueState()).toEqual({
      pendingValidations: [],
      queueStatus: "idle",
      queueError: null,
    });

    vi.stubEnv("VITE_API", "");
    expect(getInitialVerifierQueueState()).toEqual({
      pendingValidations: initialPending,
      queueStatus: "ready",
      queueError: null,
    });
  });

  it("tracks loading, error, and retry states without leaking vault IDs or addresses", async () => {
    useVerifierStore.setState(getInitialVerifierQueueState());

    let rejectFirst!: (err: Error) => void;
    mockListPendingValidations.mockImplementationOnce(
      () =>
        new Promise<ValidationTask[]>((_, reject) => {
          rejectFirst = reject;
        }),
    );

    const firstLoad = useVerifierStore.getState().loadQueue();
    expect(useVerifierStore.getState().queueStatus).toBe("loading");
    expect(useVerifierStore.getState().queueError).toBeNull();
    expect(useVerifierStore.getState().pendingValidations).toEqual([]);

    rejectFirst(new Error("Failed for vault-secret-123 owned by 0xDEADBEEF1234567890"));
    await firstLoad;

    expect(useVerifierStore.getState().queueStatus).toBe("error");
    expect(useVerifierStore.getState().queueError).toBeTruthy();
    expect(useVerifierStore.getState().queueError).not.toContain("vault-secret-123");
    expect(useVerifierStore.getState().queueError).not.toContain("0xDEADBEEF");

    let resolveRetry!: (tasks: ValidationTask[]) => void;
    mockListPendingValidations.mockImplementationOnce(
      () =>
        new Promise<ValidationTask[]>((resolve) => {
          resolveRetry = resolve;
        }),
    );

    const retryLoad = useVerifierStore.getState().loadQueue({ force: true });
    expect(useVerifierStore.getState().queueStatus).toBe("loading");
    expect(useVerifierStore.getState().queueError).toBeNull();

    resolveRetry([task("api-1")]);
    await retryLoad;

    expect(useVerifierStore.getState().queueStatus).toBe("ready");
    expect(useVerifierStore.getState().queueError).toBeNull();
    expect(useVerifierStore.getState().pendingValidations.map((item) => item.id)).toEqual(["api-1"]);
  });

  it("keeps the last good queue when a forced refresh fails", async () => {
    useVerifierStore.setState({
      pendingValidations: [task("good-1")],
      queueStatus: "ready",
      queueError: null,
    });
    mockListPendingValidations.mockRejectedValueOnce(new Error("network down"));

    await useVerifierStore.getState().loadQueue({ force: true });

    expect(useVerifierStore.getState().queueStatus).toBe("error");
    expect(useVerifierStore.getState().queueError).toBeTruthy();
    expect(useVerifierStore.getState().pendingValidations.map((item) => item.id)).toEqual(["good-1"]);
  });
});
