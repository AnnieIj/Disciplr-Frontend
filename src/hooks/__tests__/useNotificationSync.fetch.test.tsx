import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listAllActivity: vi.fn(),
  listVaults: vi.fn(),
  setNotification: vi.fn(),
  setPagination: vi.fn(),
  setIsLoadingMore: vi.fn(),
  buildNotifications: vi.fn(),
}));

vi.mock("../../context/WalletContext", () => ({
  useOptionalWallet: () => ({ address: "WALLET", isDemo: false }),
}));

vi.mock("../../services/vaultService", () => ({
  listAllActivity: (...args: unknown[]) => mocks.listAllActivity(...args),
  listVaults: (...args: unknown[]) => mocks.listVaults(...args),
}));

vi.mock("../../Zustand/Store", () => ({
  useNotification: (selector: (state: unknown) => unknown) =>
    selector({
      notification: [],
      setNotification: mocks.setNotification,
      setPagination: mocks.setPagination,
      setIsLoadingMore: mocks.setIsLoadingMore,
    }),
  useNotificationPreferences: (selector: (state: unknown) => unknown) =>
    selector({ vaultOverrides: {} }),
}));

vi.mock("../../services/connectivity", () => {
  const store = { getState: () => ({ status: "online" }) };
  const useConnectivityStore = (selector: (state: { status: string }) => unknown) =>
    selector(store.getState());
  (useConnectivityStore as unknown as typeof store).getState = store.getState;
  return { useConnectivityStore };
});

vi.mock("../useOnRecovered", () => ({
  useOnRecovered: vi.fn(),
}));

vi.mock("../../utils/crossTab", () => ({
  createCrossTabChannel: () => ({
    subscribe: () => () => {},
    publish: vi.fn(),
    close: vi.fn(),
  }),
}));

vi.mock("../../components/Notification/exampleNotification/example", () => ({
  getNotifications: () => [],
}));

vi.mock("../../utils/buildNotifications", () => ({
  buildNotifications: (...args: unknown[]) => mocks.buildNotifications(...args),
}));

vi.mock("../../utils/notificationPersistence", () => ({
  loadNotificationState: () => ({ dismissed: [], read: [] }),
  saveNotificationState: vi.fn(),
}));

import { useNotificationSync } from "../useNotificationSync";

describe("useNotificationSync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listVaults.mockResolvedValue([
      { id: "owned", name: "Q1 Savings", creatorAddress: "WALLET", verifierAddress: "OTHER" },
      { id: "other", name: "Q1 Savings", creatorAddress: "OTHER", verifierAddress: "OTHER" },
    ]);
  });

  it("matches duplicate vault names by vault ID", async () => {
    mocks.listAllActivity.mockResolvedValue([
      { id: "owned", type: "validate", vaultId: "owned", vault: "Q1 Savings", from: "A", to: "B" },
      { id: "other", type: "validate", vaultId: "other", vault: "Q1 Savings", from: "A", to: "B" },
    ]);
    mocks.buildNotifications.mockImplementation((activity: unknown[]) =>
      activity.map((item) => ({ id: `activity:${(item as { id: string }).id}` })),
    );

    renderHook(() => useNotificationSync());

    await waitFor(() => expect(mocks.buildNotifications).toHaveBeenCalled());
    const [relevantActivity] = mocks.buildNotifications.mock.calls[0];
    expect(relevantActivity).toEqual([
      expect.objectContaining({ id: "owned", vaultId: "owned" }),
    ]);
  });

  it("includes records without a vaultId only through the address fallback", async () => {
    mocks.listAllActivity.mockResolvedValue([
      { id: "address-match", type: "release", vault: "Unknown", from: "WALLET", to: "B" },
      { id: "no-match", type: "release", vault: "Unknown", from: "A", to: "B" },
    ]);
    mocks.buildNotifications.mockReturnValue([]);

    renderHook(() => useNotificationSync());

    await waitFor(() => expect(mocks.buildNotifications).toHaveBeenCalled());
    const [relevantActivity] = mocks.buildNotifications.mock.calls[0];
    expect(relevantActivity).toEqual([
      expect.objectContaining({ id: "address-match" }),
    ]);
  });
});
