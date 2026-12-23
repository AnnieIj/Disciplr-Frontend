import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  apiListNotifications,
  apiMarkAllNotificationsRead,
  parseApiNotification,
} from "../api";
import {
  appendUniqueNotifications,
  mergeNotifications,
} from "../../utils/mergeNotifications";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "../../hooks/useNotificationSync";
import { useNotification } from "../../Zustand/Store";
import { __resetToastStoreForTests, useToastStore } from "../../Zustand/toastStore";

describe("api notifications client and parsers", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubEnv("VITE_API", "http://localhost:4000/api");
    __resetToastStoreForTests();
    useNotification.setState({
      notification: [],
      nextCursor: null,
      isLoadingMore: false,
      loadMore: null,
    });
  });

  it("drops notification items without a valid id", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            items: [
              { id: "n-1", title: "Valid", message: "ok", category: "system", isRead: false, timestamp: "2026-10-01T00:00:00.000Z" },
              { title: "Missing id", message: "bad" },
              { id: "   ", title: "Blank id", message: "bad" },
              null,
            ],
            nextCursor: "cursor-2",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    expect(parseApiNotification({ title: "No ID" }).ok).toBe(false);
    const result = await apiListNotifications({ status: "all" });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe("n-1");
    expect(result.nextCursor).toBe("cursor-2");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("merges server and derived notifications with server winning on ID and activity ID collisions", () => {
    const server = [
      {
        id: "srv-1",
        type: "vault_created_successfully",
        title: "Server Vault Created",
        message: "From server",
        category: "vault",
        isUrgent: false,
        isRead: true,
        timestamp: "2026-10-02T00:00:00.000Z",
        activityId: "act-1",
      },
    ];
    const derived = [
      {
        id: "activity:act-1",
        type: "vault_created_successfully",
        title: "Derived Vault Created",
        message: "From derived",
        category: "vault",
        isUrgent: false,
        isRead: false,
        timestamp: "2026-10-01T00:00:00.000Z",
      },
      {
        id: "srv-1",
        type: "system_announcement",
        title: "Duplicate ID",
        message: "Should be dropped",
        category: "system",
        isUrgent: false,
        isRead: false,
        timestamp: "2026-10-01T00:00:00.000Z",
      },
      {
        id: "deadline:v-1:24h",
        type: "vault_deadline_approaching",
        title: "Deadline",
        message: "Keep me",
        category: "vault",
        isUrgent: true,
        isRead: false,
        timestamp: "2026-10-03T00:00:00.000Z",
      },
    ];

    const merged = mergeNotifications(server, derived);
    expect(merged.map((n) => n.id)).toEqual(["deadline:v-1:24h", "srv-1"]);
    expect(merged.find((n) => n.id === "srv-1")?.isRead).toBe(true);
  });

  it("appends load-more items without duplicates", () => {
    const existing = [
      { id: "n-1", type: "system_announcement", title: "One", message: "", category: "system", isUrgent: false, isRead: false, timestamp: "2026-10-02T00:00:00.000Z" },
    ];
    const incoming = [
      { id: "n-1", type: "system_announcement", title: "Dup", message: "", category: "system", isUrgent: false, isRead: true, timestamp: "2026-10-02T00:00:00.000Z" },
      { id: "n-2", type: "system_announcement", title: "Two", message: "", category: "system", isUrgent: false, isRead: false, timestamp: "2026-10-01T00:00:00.000Z" },
    ];
    const result = appendUniqueNotifications(existing, incoming);
    expect(result.map((n) => n.id)).toEqual(["n-1", "n-2"]);
    expect(result[0].title).toBe("One");
  });

  it("rolls back isRead and shows an error toast when PATCH returns 500", async () => {
    useNotification.setState({
      notification: [
        {
          id: "n-1",
          type: "system_announcement",
          title: "Test",
          message: "Unread",
          category: "system",
          isUrgent: false,
          isRead: false,
          timestamp: "2026-10-02T00:00:00.000Z",
        },
      ],
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Server error" }), { status: 500 }),
    );

    await markNotificationRead("n-1");

    expect(useNotification.getState().notification[0].isRead).toBe(false);
    expect(useToastStore.getState().toasts.some((t) => t.variant === "error")).toBe(true);
  });

  it("issues a single POST /notifications/read-all for mark-all-read", async () => {
    useNotification.setState({
      notification: [
        { id: "n-1", type: "system_announcement", title: "1", message: "", category: "system", isUrgent: false, isRead: false, timestamp: "2026-10-02T00:00:00.000Z" },
        { id: "n-2", type: "system_announcement", title: "2", message: "", category: "system", isUrgent: false, isRead: false, timestamp: "2026-10-01T00:00:00.000Z" },
      ],
    });

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { updated: 2 } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await markAllNotificationsRead();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toContain("/notifications/read-all");
    expect(init?.method).toBe("POST");
    expect(useNotification.getState().notification.every((n) => n.isRead)).toBe(true);

    // Also verify direct helper
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { updated: 0 } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await apiMarkAllNotificationsRead();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});
