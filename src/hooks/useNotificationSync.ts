import { useEffect, useRef } from "react";
import { useOptionalWallet } from "../context/WalletContext";
import { getNotifications } from "../components/Notification/exampleNotification/example";
import { useNotification, useNotificationPreferences } from "../Zustand/Store";
import { useToastStore } from "../Zustand/toastStore";
import { listAllActivity, listVaults } from "../services/vaultService";
import {
  apiListNotifications,
  apiMarkAllNotificationsRead,
  apiMarkNotificationRead,
  isApiEnabled,
} from "../services/api";
import { buildNotifications } from "../utils/buildNotifications";
import {
  appendUniqueNotifications,
  mapApiNotificationToItem,
  mergeNotifications,
} from "../utils/mergeNotifications";
import { loadNotificationState, saveNotificationState } from "../utils/notificationPersistence";
import { createCrossTabChannel, type CrossTabChannel, type CrossTabMessage } from "../utils/crossTab";

/**
 * Marks a single notification read optimistically.
 * In API mode (when not in demo mode), issues PATCH /api/notifications/:id/read,
 * rolls back `isRead` to its previous value on failure, and shows an error toast.
 */
export async function markNotificationRead(
  id: string,
  options: { isDemo?: boolean } = {},
): Promise<void> {
  if (typeof id !== "string" || id.length === 0) return;
  const store = useNotification.getState();
  const current = store.notification;
  if (!Array.isArray(current)) return;
  const target = current.find((n) => n.id === id);
  if (!target || target.isRead) return;

  const previousIsRead = target.isRead;
  store.markRead(id);

  if (options.isDemo || !isApiEnabled()) return;

  try {
    await apiMarkNotificationRead(id);
  } catch {
    const latest = useNotification.getState().notification;
    if (Array.isArray(latest)) {
      useNotification.getState().setNotification(
        latest.map((n) => (n.id === id ? { ...n, isRead: previousIsRead } : n)),
      );
    }
    useToastStore.getState().push({
      message: "Unable to mark notification as read. Please try again.",
      variant: "error",
    });
  }
}

/**
 * Marks all notifications read optimistically.
 * In API mode (when not in demo mode), issues a single POST /api/notifications/read-all,
 * rolls back previous `isRead` values on failure, and shows an error toast.
 */
export async function markAllNotificationsRead(
  options: { isDemo?: boolean } = {},
): Promise<void> {
  const store = useNotification.getState();
  const snapshot = Array.isArray(store.notification)
    ? new Map(store.notification.map((n) => [n.id, n.isRead]))
    : new Map<string, boolean>();

  store.markAllRead();

  if (options.isDemo || !isApiEnabled()) return;

  try {
    await apiMarkAllNotificationsRead();
  } catch {
    const latest = useNotification.getState().notification;
    if (Array.isArray(latest)) {
      useNotification.getState().setNotification(
        latest.map((n) => (snapshot.has(n.id) ? { ...n, isRead: snapshot.get(n.id)! } : n)),
      );
    }
    useToastStore.getState().push({
      message: "Unable to mark all notifications as read. Please try again.",
      variant: "error",
    });
  }
}

export function useNotificationSync(): void {
  const wallet = useOptionalWallet();
  const address = wallet?.address ?? null;
  const isDemo = wallet?.isDemo ?? false;
  const vaultOverrides = useNotificationPreferences((state) => state.vaultOverrides);
  const notifications = useNotification((state) => state.notification);
  const setNotification = useNotification((state) => state.setNotification);
  const setPagination = useNotification((state) => state.setPagination);
  const setIsLoadingMore = useNotification((state) => state.setIsLoadingMore);
  const readyOwnerRef = useRef<string | null>(null);
  const dismissedRef = useRef<Set<string>>(new Set());
  const previousIdsRef = useRef<Set<string>>(new Set());
  const cursorRef = useRef<string | null>(null);
  const channelRef = useRef<CrossTabChannel<CrossTabMessage> | null>(null);
  const addressRef = useRef<string | null>(address);
  const isDemoRef = useRef(isDemo);
  const remoteApplyingRef = useRef(false);
  addressRef.current = address;
  isDemoRef.current = isDemo;

  // Subscribe to notification state changes from other tabs. State is only
  // applied when both tabs share the same wallet address.
  useEffect(() => {
    const channel = createCrossTabChannel<CrossTabMessage>('notifications');
    channelRef.current = channel;
    const unsubscribe = channel.subscribe((message) => {
      if (message.type !== 'notifications:state') return;
      const currentAddress = addressRef.current;
      if (!currentAddress || isDemoRef.current) return;
      if (message.address !== currentAddress) return;
      if (readyOwnerRef.current !== currentAddress) return;

      const persisted = loadNotificationState(currentAddress);
      const dismissed = new Set(persisted.dismissed);
      const read = new Set(persisted.read);
      const current = useNotification.getState().notification;
      const next = current
        .filter((item) => !dismissed.has(item.id))
        .map((item) => (read.has(item.id) ? { ...item, isRead: true } : item));
      dismissedRef.current = dismissed;
      remoteApplyingRef.current = true;
      setNotification(next);
    });
    return () => {
      unsubscribe();
      channel.close();
      if (channelRef.current === channel) {
        channelRef.current = null;
      }
    };
  }, [setNotification]);

  useEffect(() => {
    let active = true;
    readyOwnerRef.current = null;
    cursorRef.current = null;
    remoteApplyingRef.current = false;
    setNotification([]);
    setPagination(null, null);
    setIsLoadingMore(false);

    if (isDemo) {
      setNotification([...getNotifications()]);
      return () => { active = false; };
    }
    if (!address) return () => { active = false; };

    const apiMode = isApiEnabled();

    const loadDerived = () =>
      Promise.all([listAllActivity(), listVaults()])
        .then(([activity, vaults]) => {
          const relevantVaults = vaults.filter((vault) =>
            vault.creatorAddress === address || vault.verifierAddress === address,
          );
          const names = new Set(relevantVaults.map((vault) => vault.name));
          const relevantActivity = activity.filter((item) => names.has(item.vault) || item.from === address || item.to === address);
          return buildNotifications(relevantActivity, relevantVaults, new Date(), { vaultOverrides });
        })
        .catch(() => []);

    const persisted = loadNotificationState(address);
    const dismissed = new Set(persisted.dismissed);
    const read = new Set(persisted.read);
    dismissedRef.current = dismissed;

    if (!apiMode) {
      loadDerived().then((built) => {
        if (!active) return;
        const visible = built
          .filter((item) => !dismissed.has(item.id))
          .map((item) => ({ ...item, isRead: read.has(item.id) }));
        previousIdsRef.current = new Set(visible.map((item) => item.id));
        setNotification(visible);
        readyOwnerRef.current = address;
      }).catch(() => {
        if (active) {
          setNotification([]);
          readyOwnerRef.current = address;
        }
      });
      return () => { active = false; };
    }

    const loadMore = async () => {
      const nextCursor = cursorRef.current;
      if (!nextCursor || !active) return;
      setIsLoadingMore(true);
      try {
        const page = await apiListNotifications({ cursor: nextCursor, status: "all" });
        if (!active) return;
        cursorRef.current = page.nextCursor;
        const incoming = page.items
          .map(mapApiNotificationToItem)
          .filter((item) => !dismissedRef.current.has(item.id));
        const current = useNotification.getState().notification;
        const merged = appendUniqueNotifications(current, incoming);
        previousIdsRef.current = new Set(merged.map((item) => item.id));
        setNotification(merged);
        setPagination(page.nextCursor, page.nextCursor ? loadMore : null);
      } catch {
        if (active) {
          useToastStore.getState().push({
            message: "Unable to load more notifications. Please try again.",
            variant: "error",
          });
        }
      } finally {
        if (active) setIsLoadingMore(false);
      }
    };

    Promise.all([
      apiListNotifications({ status: "all" }).catch(() => null),
      loadDerived(),
    ]).then(([serverPage, built]) => {
      if (!active) return;
      const derivedItems = built
        .filter((item) => !dismissed.has(item.id))
        .map((item) => ({ ...item, isRead: read.has(item.id) }));

      if (!serverPage) {
        previousIdsRef.current = new Set(derivedItems.map((item) => item.id));
        setNotification(derivedItems);
        setPagination(null, null);
      // Vault names can be duplicated, so match activity by immutable vault IDs.
      const ids = new Set(relevantVaults.map((vault) => vault.id));
      const relevantActivity = activity.filter((item) =>
        (typeof item.vaultId === "string" && ids.has(item.vaultId)) ||
        item.from === address ||
        item.to === address
      );
        readyOwnerRef.current = address;
        return;
      }

      const serverItems = serverPage.items
        .map(mapApiNotificationToItem)
        .filter((item) => !dismissed.has(item.id));
      const merged = mergeNotifications(serverItems, derivedItems);
      cursorRef.current = serverPage.nextCursor;
      previousIdsRef.current = new Set(merged.map((item) => item.id));
      setNotification(merged);
      setPagination(serverPage.nextCursor, serverPage.nextCursor ? loadMore : null);
      readyOwnerRef.current = address;
    });

    return () => { active = false; };
  }, [address, isDemo, setIsLoadingMore, setNotification, setPagination, vaultOverrides]);

  useEffect(() => {
    if (isDemo || !address || readyOwnerRef.current !== address) return;
    for (const id of previousIdsRef.current) {
      if (!notifications.some((item) => item.id === id)) dismissedRef.current.add(id);
    }
    previousIdsRef.current = new Set(notifications.map((item) => item.id));
    saveNotificationState(address, {
      read: notifications.filter((item) => item.isRead).map((item) => item.id),
      dismissed: [...dismissedRef.current],
    });
    if (remoteApplyingRef.current) {
      remoteApplyingRef.current = false;
    } else {
      channelRef.current?.publish({ type: 'notifications:state', address });
    }
  }, [address, isDemo, notifications]);
}
