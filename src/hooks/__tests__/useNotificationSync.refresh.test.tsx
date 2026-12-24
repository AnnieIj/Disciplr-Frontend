/**
 * Tests for the refresh / polling behaviour added to useNotificationSync:
 *
 *  - 60 s interval while visible adds new notifications
 *  - Hiding the tab stops calls
 *  - A rejected refresh leaves the previous list intact
 *  - Two rapid focus events (visibilitychange) produce only one in-flight load
 *  - Recovery from offline triggers an immediate refresh
 *  - Demo mode never polls
 */
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Vault, VaultActivityRecord } from "../../services/vaultService";
import type { NotificationItem } from "../../Zustand/Store";

// ─────────────────────────────────────────────────────────────────────────────
// Everything that a vi.mock() factory body references must be hoisted.
// ─────────────────────────────────────────────────────────────────────────────

const mockUseOptionalWallet = vi.hoisted(() => vi.fn());
const mockListAllActivity   = vi.hoisted(() => vi.fn<() => Promise<VaultActivityRecord[]>>());
const mockListVaults        = vi.hoisted(() => vi.fn<() => Promise<Vault[]>>());

/** Mutated per-test to simulate going offline. */
const connectivityRef = vi.hoisted(() => ({ status: "online" as string }));

/** Captured when the hook calls useOnRecovered(cb). */
const recoveryRef = vi.hoisted(() => ({ callback: null as (() => void) | null }));

/**
 * Minimal in-process notification store. Avoids importing real Store.ts, which
 * has a pre-existing ReferenceError crash from an orphaned code fragment.
 */
const notifStoreH = vi.hoisted(() => {
  type S = {
    notification: NotificationItem[];
    setNotification: (items: NotificationItem[]) => void;
    setPagination:   (cursor: string | null, fn: (() => void) | null) => void;
    setIsLoadingMore: (v: boolean) => void;
    dismiss:   (id: string) => void;
    markRead:  (id: string) => void;
    markAllRead: () => void;
  };

  let notifications: NotificationItem[] = [];

  const getState = (): S => ({
    notification: notifications,
    setNotification: (items) => { notifications = items; },
    setPagination:   () => {},
    setIsLoadingMore: () => {},
    dismiss:   (id) => { notifications = notifications.filter((n) => n.id !== id); },
    markRead:  (id) => { notifications = notifications.map((n) => n.id === id ? { ...n, isRead: true } : n); },
    markAllRead: ()  => { notifications = notifications.map((n) => ({ ...n, isRead: true })); },
  });

  function useNotification(selector: (s: S) => unknown) { return selector(getState()); }
  (useNotification as unknown as { getState: typeof getState }).getState = getState;
  (useNotification as unknown as { reset: () => void }).reset = () => { notifications = []; };

  return useNotification as typeof useNotification & {
    getState: typeof getState;
    reset: () => void;
  };
});

const prefsStoreH = vi.hoisted(() => {
  function useNotificationPreferences(selector: (s: { vaultOverrides: Record<string, boolean> }) => unknown) {
    return selector({ vaultOverrides: {} });
  }
  return useNotificationPreferences;
});

// ─────────────────────────────────────────────────────────────────────────────
// Module mocks
// ─────────────────────────────────────────────────────────────────────────────

vi.mock("../../Zustand/Store", () => ({
  useNotification: notifStoreH,
  useNotificationPreferences: prefsStoreH,
}));

vi.mock("../../context/WalletContext", () => ({
  useOptionalWallet: () => mockUseOptionalWallet(),
}));

vi.mock("../../services/vaultService", () => ({
  listAllActivity: () => mockListAllActivity(),
  listVaults:      () => mockListVaults(),
}));

vi.mock("../../utils/notificationPersistence", () => ({
  loadNotificationState: () => ({ read: [], dismissed: [] }),
  saveNotificationState: vi.fn(),
}));

vi.mock("../../utils/buildNotifications", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../utils/buildNotifications")>();
  return { ...actual };
});

vi.mock("../../services/connectivity", () => {
  // Returns a selector-shaped function AND exposes getState() so the hook can
  // call useConnectivityStore.getState().status inside setInterval callbacks
  // (where React has not re-rendered and refs are stale).
  const store = {
    getState: () => ({ status: connectivityRef.status }),
  };
  const useConnectivityStore = (selector: (state: { status: string }) => unknown) =>
    selector(store.getState());
  (useConnectivityStore as unknown as typeof store).getState = store.getState;
  return { useConnectivityStore };
});

vi.mock("../useOnRecovered", () => ({
  useOnRecovered: (cb: () => void) => { recoveryRef.callback = cb; },
}));

vi.mock("../../utils/crossTab", () => ({
  createCrossTabChannel: () => ({
    subscribe: () => () => {},
    publish:   vi.fn(),
    close:     vi.fn(),
  }),
}));

vi.mock("../../components/Notification/exampleNotification/example", () => ({
  getNotifications: () => [
    {
      id: "demo-1", type: "vault_created_successfully", category: "vault",
      title: "Demo", message: "Demo",
      timestamp: "2026-01-01T00:00:00.000Z", isUrgent: false, isRead: false,
    },
  ],
}));

// ─────────────────────────────────────────────────────────────────────────────
// Post-mock imports
// ─────────────────────────────────────────────────────────────────────────────

import { NOTIFICATION_REFRESH_MS, useNotificationSync } from "../useNotificationSync";

// ─────────────────────────────────────────────────────────────────────────────
// Typed aliases
// ─────────────────────────────────────────────────────────────────────────────

const useNotification = notifStoreH as unknown as {
  getState: () => { notification: NotificationItem[] };
  reset:    () => void;
};

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
}
function fireVisibilityChange() { document.dispatchEvent(new Event("visibilitychange")); }

function makeVault(overrides: Partial<Vault> = {}): Vault {
  return {
    id: "v1", name: "My Vault",
    creatorAddress: "WALLET", verifierAddress: "VERIFIER",
    amount: 500, currency: "USDC",
    deadline: "2099-12-31T00:00:00.000Z", status: "active",
    ...overrides,
  } as Vault;
}

function makeActivity(overrides: Partial<VaultActivityRecord> = {}): VaultActivityRecord {
  return {
    id: "act-1", type: "create", vault: "My Vault", vaultId: "v1",
    from: "WALLET", to: "VERIFIER",
    amount: 500, fee: 0, block: 1, hash: "0x1",
    status: "confirmed", timestamp: new Date("2026-06-01T10:00:00.000Z"), memo: "",
    ...overrides,
  };
}

function Harness() { useNotificationSync(); return null; }

/** Render and flush all initial async work. */
async function renderAndSettle() {
  const view = render(<Harness />);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  return view;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tests
// ─────────────────────────────────────────────────────────────────────────────

describe("useNotificationSync – refresh / polling", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setVisibility("visible");
    connectivityRef.status = "online";
    recoveryRef.callback   = null;
    useNotification.reset();
    vi.clearAllMocks();
    mockUseOptionalWallet.mockReturnValue({ address: "WALLET", isDemo: false });
    mockListVaults.mockResolvedValue([makeVault()]);
    mockListAllActivity.mockResolvedValue([makeActivity()]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  // ── Interval adds new items ─────────────────────────────────────────────────

  it("adds a new notification after the interval elapses", async () => {
    await renderAndSettle();
    expect(useNotification.getState().notification).toHaveLength(1);

    const callsBefore = mockListAllActivity.mock.calls.length;

    mockListAllActivity.mockResolvedValue([
      makeActivity(),
      makeActivity({ id: "act-2" }),
    ]);

    await act(async () => {
      vi.advanceTimersByTime(NOTIFICATION_REFRESH_MS);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockListAllActivity.mock.calls.length).toBeGreaterThan(callsBefore);
    expect(useNotification.getState().notification).toHaveLength(2);
  });

  // ── Hiding stops calls ──────────────────────────────────────────────────────

  it("stops polling when the tab is hidden", async () => {
    await renderAndSettle();
    expect(useNotification.getState().notification).toHaveLength(1);

    setVisibility("hidden");
    act(() => { fireVisibilityChange(); });

    const callsAfterHide = mockListAllActivity.mock.calls.length;

    await act(async () => {
      vi.advanceTimersByTime(NOTIFICATION_REFRESH_MS * 3);
      await Promise.resolve();
    });

    expect(mockListAllActivity.mock.calls.length).toBe(callsAfterHide);
  });

  // ── Failure keeps the list ──────────────────────────────────────────────────

  it("keeps existing notifications when a refresh fails", async () => {
    await renderAndSettle();
    expect(useNotification.getState().notification).toHaveLength(1);

    mockListAllActivity.mockRejectedValue(new Error("network error"));
    mockListVaults.mockRejectedValue(new Error("network error"));

    await act(async () => {
      vi.advanceTimersByTime(NOTIFICATION_REFRESH_MS);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockListAllActivity.mock.calls.length).toBeGreaterThan(1);
    expect(useNotification.getState().notification).toHaveLength(1);
    expect(useNotification.getState().notification[0].id).toBe("activity:act-1");
  });

  // ── Two rapid focus events → one in-flight load ─────────────────────────────

  it("does not run concurrent loads on rapid visibilitychange events", async () => {
    // Start hidden so no interval is set on mount.
    setVisibility("hidden");

    let resolveFirst!: (v: VaultActivityRecord[]) => void;
    const firstActivity = new Promise<VaultActivityRecord[]>((res) => { resolveFirst = res; });
    // The initial load effect runs even when hidden; block it.
    mockListAllActivity.mockReturnValue(firstActivity);

    render(<Harness />);
    await act(async () => { await Promise.resolve(); });

    // Show: triggers one visibilitychange load.
    setVisibility("visible");
    act(() => { fireVisibilityChange(); });
    const callsAfterFirstShow = mockListAllActivity.mock.calls.length;

    // Immediately fire another show — in-flight guard blocks the second.
    act(() => { fireVisibilityChange(); });
    expect(mockListAllActivity.mock.calls.length).toBe(callsAfterFirstShow);

    // Let the in-flight resolve.
    await act(async () => { resolveFirst([makeActivity()]); await Promise.resolve(); });

    expect(useNotification.getState().notification).toHaveLength(1);
    // Still only the same number of calls.
    expect(mockListAllActivity.mock.calls.length).toBe(callsAfterFirstShow);
  });

  // ── Recovery trigger ───────────────────────────────────────────────────────

  it("refreshes immediately when connectivity recovers", async () => {
    await renderAndSettle();
    expect(useNotification.getState().notification).toHaveLength(1);

    const callsBefore = mockListAllActivity.mock.calls.length;

    mockListAllActivity.mockResolvedValue([
      makeActivity(),
      makeActivity({ id: "act-2" }),
    ]);

    await act(async () => {
      recoveryRef.callback?.();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockListAllActivity.mock.calls.length).toBeGreaterThan(callsBefore);
    expect(useNotification.getState().notification).toHaveLength(2);
  });

  // ── Offline skips refresh ──────────────────────────────────────────────────

  it("skips the interval tick while offline", async () => {
    await renderAndSettle();
    expect(useNotification.getState().notification).toHaveLength(1);

    connectivityRef.status = "offline";
    const callsBefore = mockListAllActivity.mock.calls.length;

    await act(async () => {
      vi.advanceTimersByTime(NOTIFICATION_REFRESH_MS);
      await Promise.resolve();
    });

    expect(mockListAllActivity.mock.calls.length).toBe(callsBefore);
  });

  // ── Demo mode does not poll ────────────────────────────────────────────────

  it("does not poll in demo mode", async () => {
    mockUseOptionalWallet.mockReturnValue({ address: "DEMO", isDemo: true });

    await renderAndSettle();

    expect(useNotification.getState().notification).toHaveLength(1);
    expect(mockListAllActivity).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(NOTIFICATION_REFRESH_MS * 3);
      await Promise.resolve();
    });

    expect(mockListAllActivity).not.toHaveBeenCalled();
  });
});
