import { act, render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "zustand";
import { getNotifications } from "../../components/Notification/exampleNotification/example";
import type { Vault, VaultActivityRecord } from "../../services/vaultService";
import type { NotificationItem } from "../../Zustand/Store";

// ─────────────────────────────────────────────────────────────────────────────
// Hoisted spy references — must be declared before vi.mock() calls.
// ─────────────────────────────────────────────────────────────────────────────

const mockUseOptionalWallet     = vi.hoisted(() => vi.fn());
const mockListAllActivity       = vi.hoisted(() => vi.fn<() => Promise<VaultActivityRecord[]>>());
const mockListVaults            = vi.hoisted(() => vi.fn<() => Promise<Vault[]>>());
const mockLoadNotificationState = vi.hoisted(() => vi.fn());
const mockSaveNotificationState = vi.hoisted(() => vi.fn());
const mockBuildNotifications    = vi.hoisted(() => vi.fn());

// ─────────────────────────────────────────────────────────────────────────────
// Lazy store references — initialised after module imports resolve.
// vi.mock factories cannot reference `let` variables at their declaration site,
// but they CAN call accessor functions defined on a plain object that is
// initialised before the factory runs (via vi.hoisted).
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Container initialised in vi.hoisted() (runs before vi.mock factories).
 * The actual Zustand stores are created after all module imports complete
 * and injected into this container inside the module body.
 */
const storeContainer = vi.hoisted(() => ({
  useNotification:        null as unknown,
  useNotificationPreferences: null as unknown,
}));

// ─────────────────────────────────────────────────────────────────────────────
// Module mocks — reference storeContainer, NOT the stores directly.
// ─────────────────────────────────────────────────────────────────────────────

vi.mock("../../Zustand/Store", () => ({
  get useNotification()        { return storeContainer.useNotification; },
  get useNotificationPreferences() { return storeContainer.useNotificationPreferences; },
}));

vi.mock("../../context/WalletContext", () => ({
  useOptionalWallet: () => mockUseOptionalWallet(),
}));

vi.mock("../../services/vaultService", () => ({
  listAllActivity: () => mockListAllActivity(),
  listVaults:      () => mockListVaults(),
}));

vi.mock("../../utils/notificationPersistence", () => ({
  loadNotificationState:  (...args: unknown[]) => mockLoadNotificationState(...args),
  saveNotificationState:  (...args: unknown[]) => mockSaveNotificationState(...args),
}));

vi.mock("../../utils/buildNotifications", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../utils/buildNotifications")>();
  return {
    ...actual,
    buildNotifications: (...args: Parameters<typeof actual.buildNotifications>) => {
      mockBuildNotifications(...args);
      return actual.buildNotifications(...args);
    },
  };
});

vi.mock("../../services/connectivity", () => {
  const store = { getState: () => ({ status: "online" }) };
  const useConnectivityStore = (selector: (s: { status: string }) => unknown) =>
    selector(store.getState());
  (useConnectivityStore as unknown as typeof store).getState = store.getState;
  return { useConnectivityStore };
});

vi.mock("../useOnRecovered", () => ({ useOnRecovered: vi.fn() }));

vi.mock("../../utils/crossTab", () => ({
  createCrossTabChannel: () => ({
    subscribe: () => () => {},
    publish:   vi.fn(),
    close:     vi.fn(),
  }),
}));

// ─────────────────────────────────────────────────────────────────────────────
// Real Zustand stores — created here (after imports), injected into the
// container so the mock factories can forward calls to them.
// ─────────────────────────────────────────────────────────────────────────────

interface NotifState {
  notification:     NotificationItem[];
  setNotification:  (items: NotificationItem[]) => void;
  setPagination:    (cursor: string | null, fn: (() => void) | null) => void;
  setIsLoadingMore: (v: boolean) => void;
  dismiss:          (id: string) => void;
  markRead:         (id: string) => void;
  markAllRead:      () => void;
}

const useNotification = create<NotifState>((set) => ({
  notification: [],
  setNotification: (items) => set({ notification: items }),
  setPagination:   vi.fn() as unknown as NotifState["setPagination"],
  setIsLoadingMore:vi.fn() as unknown as NotifState["setIsLoadingMore"],
  dismiss:  (id) => set((s) => ({ notification: s.notification.filter((n) => n.id !== id) })),
  markRead: (id) => set((s) => ({ notification: s.notification.map((n) => n.id === id ? { ...n, isRead: true } : n) })),
  markAllRead: () => set((s) => ({ notification: s.notification.map((n) => ({ ...n, isRead: true })) })),
}));

const useNotificationPreferences = create<{ vaultOverrides: Record<string, boolean> }>(() => ({
  vaultOverrides: {},
}));

// Inject into the container so the mock proxy forwards to the real stores.
storeContainer.useNotification        = useNotification;
storeContainer.useNotificationPreferences = useNotificationPreferences;

// ─────────────────────────────────────────────────────────────────────────────
// Hook import must come AFTER all vi.mock() calls and store construction.
// ─────────────────────────────────────────────────────────────────────────────

import { useNotificationSync } from "../useNotificationSync";

// ─────────────────────────────────────────────────────────────────────────────
// Test helpers
// ─────────────────────────────────────────────────────────────────────────────

type MockWalletState = { address: string | null; isDemo: boolean } | null;

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject:  (reason?: unknown) => void;
};

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!:  (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function makeVault(overrides: Partial<Vault> = {}): Vault {
  return {
    id: "vault-1", name: "Alpha Vault",
    creatorAddress: "WALLET_A", verifierAddress: "VERIFIER_1",
    amount: 1000, currency: "USDC",
    deadline: "2099-01-01T00:00:00.000Z", status: "active",
    ...overrides,
  } as Vault;
}

function makeActivity(overrides: Partial<VaultActivityRecord> = {}): VaultActivityRecord {
  return {
    id: "act-1", type: "create", vault: "Alpha Vault",
    from: "WALLET_A", to: "VERIFIER_1",
    amount: 1000, fee: 0.001, block: 100, hash: "0xabc",
    status: "confirmed", timestamp: new Date("2026-04-24T10:00:00.000Z"), memo: "",
    ...overrides,
  };
}

function NotificationSyncHarness() {
  useNotificationSync();
  return null;
}

function renderNotificationSyncHarness(initialWallet: MockWalletState) {
  mockUseOptionalWallet.mockReturnValue(initialWallet);
  const view = render(<NotificationSyncHarness />);
  return {
    ...view,
    setWallet(next: MockWalletState) {
      mockUseOptionalWallet.mockReturnValue(next);
      view.rerender(<NotificationSyncHarness />);
    },
    getNotifications: () => useNotification.getState().notification,
    dismiss:  (id: string) => { act(() => { useNotification.getState().dismiss(id); }); },
    markRead: (id: string) => { act(() => { useNotification.getState().markRead(id); }); },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Tests
// ─────────────────────────────────────────────────────────────────────────────

describe("useNotificationSync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useNotification.setState({ notification: [] });
    useNotificationPreferences.setState({ vaultOverrides: {} });
    mockLoadNotificationState.mockReturnValue({ read: [], dismissed: [] });
    mockListAllActivity.mockResolvedValue([]);
    mockListVaults.mockResolvedValue([]);
  });

  it("ignores a stale response after wallet switch", async () => {
    const activityA = createDeferred<VaultActivityRecord[]>();
    const vaultsA   = createDeferred<Vault[]>();
    const activityB = createDeferred<VaultActivityRecord[]>();
    const vaultsB   = createDeferred<Vault[]>();

    mockListAllActivity
      .mockReturnValueOnce(activityA.promise)
      .mockReturnValueOnce(activityB.promise);
    mockListVaults
      .mockReturnValueOnce(vaultsA.promise)
      .mockReturnValueOnce(vaultsB.promise);

    const harness = renderNotificationSyncHarness({ address: "WALLET_A", isDemo: false });
    harness.setWallet({ address: "WALLET_B", isDemo: false });

    await act(async () => {
      activityB.resolve([makeActivity({ id: "b-1", vault: "Beta Vault", from: "WALLET_B" })]);
      vaultsB.resolve([makeVault({ id: "vault-b", name: "Beta Vault", creatorAddress: "WALLET_B" })]);
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(harness.getNotifications().map((n) => n.id)).toEqual(["activity:b-1"]);
    });

    await act(async () => {
      activityA.resolve([makeActivity({ id: "a-1", vault: "Alpha Vault", from: "WALLET_A" })]);
      vaultsA.resolve([makeVault({ id: "vault-a", name: "Alpha Vault", creatorAddress: "WALLET_A" })]);
      await Promise.resolve();
    });

    expect(harness.getNotifications().map((n) => n.id)).toEqual(["activity:b-1"]);
  });

  it("applies persisted read state", async () => {
    mockListVaults.mockResolvedValue([
      makeVault({ id: "vault-1", name: "Alpha Vault", creatorAddress: "WALLET_A" }),
    ]);
    mockListAllActivity.mockResolvedValue([
      makeActivity({ id: "act-1", vault: "Alpha Vault", from: "WALLET_A", timestamp: new Date("2026-04-24T10:00:00.000Z") }),
      makeActivity({ id: "act-2", vault: "Alpha Vault", from: "WALLET_A", timestamp: new Date("2026-04-24T09:00:00.000Z") }),
    ]);
    mockLoadNotificationState.mockReturnValue({ read: ["activity:act-1"], dismissed: [] });

    const harness = renderNotificationSyncHarness({ address: "WALLET_A", isDemo: false });

    await waitFor(() => { expect(harness.getNotifications()).toHaveLength(2); });

    const byId = new Map(harness.getNotifications().map((n) => [n.id, n]));
    expect(byId.get("activity:act-1")?.isRead).toBe(true);
    expect(byId.get("activity:act-2")?.isRead).toBe(false);
    expect(mockLoadNotificationState).toHaveBeenCalledWith("WALLET_A");
  });

  it("hides persisted dismissed ids", async () => {
    mockListVaults.mockResolvedValue([
      makeVault({ id: "vault-1", name: "Alpha Vault", creatorAddress: "WALLET_A" }),
    ]);
    mockListAllActivity.mockResolvedValue([
      makeActivity({ id: "act-1", vault: "Alpha Vault", from: "WALLET_A" }),
      makeActivity({ id: "act-2", vault: "Alpha Vault", from: "WALLET_A" }),
    ]);
    mockLoadNotificationState.mockReturnValue({ read: [], dismissed: ["activity:act-1"] });

    const harness = renderNotificationSyncHarness({ address: "WALLET_A", isDemo: false });

    await waitFor(() => {
      expect(harness.getNotifications().map((n) => n.id)).toEqual(["activity:act-2"]);
    });
  });

  it("persists removals as dismissed", async () => {
    mockListVaults.mockResolvedValue([
      makeVault({ id: "vault-1", name: "Alpha Vault", creatorAddress: "WALLET_A" }),
    ]);
    mockListAllActivity.mockResolvedValue([
      makeActivity({ id: "act-1", vault: "Alpha Vault", from: "WALLET_A" }),
      makeActivity({ id: "act-2", vault: "Alpha Vault", from: "WALLET_A" }),
    ]);
    mockLoadNotificationState.mockReturnValue({
      read: ["activity:act-2"], dismissed: ["activity:old"],
    });

    const harness = renderNotificationSyncHarness({ address: "WALLET_A", isDemo: false });

    // Wait for the async load to complete and React to settle.
    await waitFor(() => { expect(harness.getNotifications()).toHaveLength(2); });

    mockSaveNotificationState.mockClear();

    // Zustand's `dismiss` triggers a React re-render via its subscription.
    // Wrap in act so all effects flush.
    await act(async () => {
      useNotification.getState().dismiss("activity:act-1");
    });

    await waitFor(() => {
      expect(mockSaveNotificationState).toHaveBeenCalledWith("WALLET_A", {
        read:      ["activity:act-2"],
        dismissed: ["activity:old", "activity:act-1"],
      });
    });
  });

  it("demo mode does not persist", async () => {
    const harness = renderNotificationSyncHarness({ address: "DEMO_WALLET", isDemo: true });

    await waitFor(() => {
      expect(harness.getNotifications()).toEqual([...getNotifications()]);
    });

    harness.dismiss(getNotifications()[0].id);
    harness.markRead(getNotifications()[2].id);

    expect(mockListAllActivity).not.toHaveBeenCalled();
    expect(mockListVaults).not.toHaveBeenCalled();
    expect(mockSaveNotificationState).not.toHaveBeenCalled();
  });

  it("passes vaultOverrides from preferences store to buildNotifications", async () => {
    const vaultOverrides = { "vault-1": false };
    useNotificationPreferences.setState({ vaultOverrides });

    mockListVaults.mockResolvedValue([
      makeVault({ id: "vault-1", name: "Alpha Vault", creatorAddress: "WALLET_A" }),
    ]);
    mockListAllActivity.mockResolvedValue([
      makeActivity({ id: "act-1", vault: "Alpha Vault", from: "WALLET_A" }),
    ]);

    const harness = renderNotificationSyncHarness({ address: "WALLET_A", isDemo: false });

    await waitFor(() => {
      expect(mockBuildNotifications).toHaveBeenCalledWith(
        expect.any(Array), expect.any(Array), expect.any(Date), { vaultOverrides },
      );
    });

    expect(harness.getNotifications()).toEqual([]);
  });

  it("clears notifications and does not fetch when wallet is disconnected", async () => {
    useNotification.setState({ notification: [...getNotifications()] });

    const harness = renderNotificationSyncHarness({ address: null, isDemo: false });

    await waitFor(() => { expect(harness.getNotifications()).toEqual([]); });

    expect(mockListAllActivity).not.toHaveBeenCalled();
    expect(mockListVaults).not.toHaveBeenCalled();
    expect(mockSaveNotificationState).not.toHaveBeenCalled();
  });

  it("keeps existing notifications when a refresh fails (does not clear)", async () => {
    mockListVaults.mockResolvedValue([
      makeVault({ id: "vault-1", name: "Alpha Vault", creatorAddress: "WALLET_A" }),
    ]);
    mockListAllActivity.mockResolvedValue([
      makeActivity({ id: "act-1", vault: "Alpha Vault", from: "WALLET_A" }),
    ]);

    const harness = renderNotificationSyncHarness({ address: "WALLET_A", isDemo: false });
    await waitFor(() => { expect(harness.getNotifications()).toHaveLength(1); });

    mockListAllActivity.mockRejectedValue(new Error("network error"));
    mockListVaults.mockRejectedValue(new Error("network error"));

    // Trigger a refresh via visibility hide→show.
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await Promise.resolve();
    });

    await waitFor(() => { expect(mockListAllActivity).toHaveBeenCalledTimes(2); });

    expect(harness.getNotifications()).toHaveLength(1);
    expect(harness.getNotifications()[0].id).toBe("activity:act-1");
  });
});
