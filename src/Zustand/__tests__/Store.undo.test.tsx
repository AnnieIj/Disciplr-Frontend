import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

const { mockSubmitValidation, mockListPendingValidations } = vi.hoisted(() => ({
  mockSubmitValidation: vi.fn(),
  mockListPendingValidations: vi.fn(),
}));

vi.mock("../../services/vaultService", () => ({
  submitValidation: mockSubmitValidation,
  listPendingValidations: mockListPendingValidations,
}));

import {
  DECISION_UNDO_MS,
  __setDecisionUndoMsForTests,
  useVerifierStore,
  type ValidationTask,
} from "../Store";
import { useToastStore, __resetToastStoreForTests } from "../toastStore";
import { __resetSessionForTests, __setSessionForTests } from "../sessionBoundary";
import { ToastViewport } from "../../components/ToastViewport";

const task = (id: string): ValidationTask => ({
  id,
  vaultName: `Vault ${id}`,
  owner: "0xowner",
  amount: "1,000 USDC",
  deadline: "2026-06-01",
  status: "pending",
  milestone: `Milestone ${id}`,
  vaultId: `vault-${id}`,
  milestoneId: `m-${id}`,
});

describe("verifier decisions — 5-second undo window (#1809)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    __setDecisionUndoMsForTests(null);
    vi.stubEnv("VITE_API", "https://api.test/api");
    mockSubmitValidation.mockReset();
    mockSubmitValidation.mockResolvedValue(undefined);
    mockListPendingValidations.mockReset();
    mockListPendingValidations.mockResolvedValue([]);
    __resetSessionForTests();
    __resetToastStoreForTests();
    useVerifierStore.setState({
      pendingValidations: [task("a"), task("b"), task("c")],
      validationHistory: [],
      pendingDecisions: {},
    });
  });

  afterEach(async () => {
    // Settle anything still pending so timers/entries cannot leak across tests.
    const flushing = useVerifierStore.getState().flushDecisions();
    await vi.runAllTimersAsync();
    await flushing;
    __resetSessionForTests();
    __resetToastStoreForTests();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("defers the API call until the undo window elapses", async () => {
    const outcomesPromise = useVerifierStore.getState().batchApprove(["a", "b"], "note");

    // Optimistic: tasks already left the queue, but nothing was submitted.
    expect(useVerifierStore.getState().pendingValidations.map((t) => t.id)).toEqual(["c"]);
    expect(Object.values(useVerifierStore.getState().pendingDecisions)).toHaveLength(1);
    expect(mockSubmitValidation).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(DECISION_UNDO_MS - 1);
    expect(mockSubmitValidation).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(mockSubmitValidation).toHaveBeenCalledTimes(2);
    await expect(outcomesPromise).resolves.toEqual([
      { id: "a", ok: true },
      { id: "b", ok: true },
    ]);
    expect(useVerifierStore.getState().pendingDecisions).toEqual({});
    expect(useVerifierStore.getState().validationHistory.map((t) => t.id).sort()).toEqual([
      "a",
      "b",
    ]);
  });

  it("shows an accessible Undo toast; undo restores pending with no API call", async () => {
    render(<ToastViewport />);
    let outcomesPromise!: ReturnType<ReturnType<typeof useVerifierStore.getState>["batchReject"]>;
    act(() => {
      outcomesPromise = useVerifierStore.getState().batchReject(["a", "b"], "nope");
    });

    const toast = screen.getByTestId("toast");
    expect(toast).toHaveAttribute("role", "status");
    expect(toast).toHaveAttribute("aria-live", "polite");
    expect(toast).toHaveTextContent(/Rejected 2 milestones - submitting in 5s/);
    const undo = screen.getByRole("button", { name: "Undo" });
    undo.focus();
    expect(undo).toHaveFocus();

    fireEvent.click(undo);
    expect(useVerifierStore.getState().pendingValidations.map((t) => t.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(useVerifierStore.getState().validationHistory).toEqual([]);
    expect(useVerifierStore.getState().pendingDecisions).toEqual({});

    await vi.advanceTimersByTimeAsync(DECISION_UNDO_MS * 2);
    expect(mockSubmitValidation).not.toHaveBeenCalled();
    await expect(outcomesPromise).resolves.toEqual([
      { id: "a", ok: false, error: "Undone", cancelled: true },
      { id: "b", ok: false, error: "Undone", cancelled: true },
    ]);
  });

  it("flushes immediately on pagehide", async () => {
    const outcomesPromise = useVerifierStore.getState().approveValidation("a", "note");
    expect(mockSubmitValidation).not.toHaveBeenCalled();

    window.dispatchEvent(new Event("pagehide"));
    await vi.advanceTimersByTimeAsync(0);

    expect(mockSubmitValidation).toHaveBeenCalledTimes(1);
    await expect(outcomesPromise).resolves.toBeUndefined();
    expect(useVerifierStore.getState().pendingDecisions).toEqual({});
  });

  it("cancels instead of submitting when the wallet changes mid-window", async () => {
    const outcomesPromise = useVerifierStore.getState().batchApprove(["a"], "note");
    expect(useVerifierStore.getState().pendingValidations.map((t) => t.id)).toEqual(["b", "c"]);

    __setSessionForTests({ address: "GNEWALLET", network: "TESTNET" });

    expect(useVerifierStore.getState().pendingValidations.map((t) => t.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(useVerifierStore.getState().pendingDecisions).toEqual({});
    await vi.advanceTimersByTimeAsync(DECISION_UNDO_MS * 2);
    expect(mockSubmitValidation).not.toHaveBeenCalled();
    await expect(outcomesPromise).resolves.toEqual([
      { id: "a", ok: false, error: "Cancelled: wallet changed", cancelled: true },
    ]);
  });

  it("pauses the countdown while the toast is hovered or focused", async () => {
    render(<ToastViewport />);
    let outcomesPromise!: ReturnType<ReturnType<typeof useVerifierStore.getState>["approveValidation"]>;
    act(() => {
      outcomesPromise = useVerifierStore.getState().approveValidation("a", "note");
    });
    const toast = screen.getByTestId("toast");

    fireEvent.mouseEnter(toast);
    await vi.advanceTimersByTimeAsync(DECISION_UNDO_MS * 3);
    expect(mockSubmitValidation).not.toHaveBeenCalled();

    fireEvent.mouseLeave(toast);
    await vi.advanceTimersByTimeAsync(DECISION_UNDO_MS);
    expect(mockSubmitValidation).toHaveBeenCalledTimes(1);
    await expect(outcomesPromise).resolves.toBeUndefined();
  });

  it("gives offline fixture mode the same undo behaviour", async () => {
    vi.stubEnv("VITE_API", "");
    render(<ToastViewport />);
    let outcomesPromise!: ReturnType<ReturnType<typeof useVerifierStore.getState>["batchApprove"]>;
    act(() => {
      outcomesPromise = useVerifierStore.getState().batchApprove(["a"], "offline");
    });

    expect(useVerifierStore.getState().validationHistory.map((t) => t.id)).toEqual(["a"]);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(useVerifierStore.getState().pendingValidations.map((t) => t.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    await expect(outcomesPromise).resolves.toEqual([
      { id: "a", ok: false, error: "Undone", cancelled: true },
    ]);
    expect(mockSubmitValidation).not.toHaveBeenCalled();
    expect(useToastStore.getState().toasts).toEqual([]);
  });
});
