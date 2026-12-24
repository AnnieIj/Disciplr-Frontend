import { useCallback, useEffect, useRef } from "react";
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
import { useConnectivityStore } from "../services/connectivity";
import { useOnRecovered } from "./useOnRecovered";

/** How often notifications are refreshed while the tab is visible. */
export const NOTIFICATION_REFRESH_MS = 60_000;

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
  const inFlightRef = useRef(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  addressRef.current = address;
  isDemoRef.current = isDemo;

  const remoteApplyingRef = useRef(false);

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

  // ── Core load ──────────────────────────────────────────────────────────────
  // Extracted into a stable useCallback so the interval, visibilitychange, and
  // recovery trigger can all share the same function reference.
  const load = useCallback(
    (opts: { initial?: boolean } = {}) => {
      const currentAddress = addressRef.current;
      if (!currentAddress || isDemoRef.current) return;

      // Skip while offline — read the store directly so this is always current
      // even when React hasn't re-rendered (e.g. inside a setInterval callback).
      if (useConnectivityStore.getState().status === 'offline') return;

      // No concurrent loads.
      if (inFlightRef.current) return;
      inFlightRef.current = true;

      const apiMode = isApiEnabled();

      const buildDerived = () =>
        Promise.all([listAllActivity(), listVaults()]).then(([activity, vaults]) => {
          const relevantVaults = vaults.filter(
            (vault) =>
              vault.creatorAddress === currentAddress ||
              vault.verifierAddress === currentAddress,
          );
          const ids = new Set(relevantVaults.map((vault) => vault.id));
          const relevantActivity = activity.filter(
            (item) =>
              (typeof item.vaultId === "string" && ids.has(item.vaultId)) ||
              item.from === currentAddress ||
              item.to === currentAddress,
          );
          return buildNotifications(relevantActivity, relevantVaults, new Date(), {
            vaultOverrides,
          });
        });

      const persisted = loadNotificationState(currentAddress);
      const dismissed = new Set(persisted.dismissed);
      const read = new Set(persisted.read);

      // On initial load, reset dismissedRef from persisted state.
      if (opts.initial) {
        dismissedRef.current = dismissed;
      }

      const applyBuilt = (built: ReturnType<typeof buildNotifications>) => {
        // Guard: address may have changed while in-flight.
        if (addressRef.current !== currentAddress) return;

        const currentDismissed = dismissedRef.current;
        const visible = built
          .filter((item) => !currentDismissed.has(item.id))
          .map((item) => ({ ...item, isRead: read.has(item.id) ? true : item.isRead }));

        const prevIds = previousIdsRef.current;
        const newItems = visible.filter((item) => !prevIds.has(item.id));
        previousIdsRef.current = new Set(visible.map((item) => item.id));
        setNotification(visible);

        if (!opts.initial && newItems.length > 0) {
          // Hand off genuinely new IDs to push delivery by ensuring they appear
          // in the store. The store update above already does that; push delivery
          // (usePushDelivery) diffs against its own seen-set.
          void newItems;
        }

        readyOwnerRef.current = currentAddress;
      };

      if (!apiMode) {
        buildDerived()
          .then((built) => {
            applyBuilt(built);
          })
          .catch(() => {
            // On failure: keep the existing list, do not clear it.
            if (addressRef.current === currentAddress && opts.initial) {
              readyOwnerRef.current = currentAddress;
            }
          })
          .finally(() => {
            inFlightRef.current = false;
          });
        return;
      }

      // API mode: load server page and derived notifications in parallel.
      const loadMore = async () => {
        const nextCursor = cursorRef.current;
        if (!nextCursor) return;
        setIsLoadingMore(true);
        try {
          const page = await apiListNotifications({ cursor: nextCursor, status: "all" });
          if (addressRef.current !== currentAddress) return;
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
          if (addressRef.current === currentAddress) {
            useToastStore.getState().push({
              message: "Unable to load more notifications. Please try again.",
              variant: "error",
            });
          }
        } finally {
          if (addressRef.current === currentAddress) setIsLoadingMore(false);
        }
      };

      Promise.all([
        apiListNotifications({ status: "all" }).catch(() => null),
        buildDerived().catch(() => null),
      ])
        .then(([serverPage, built]) => {
          if (addressRef.current !== currentAddress) return;

          const derivedItems = (built ?? [])
            .filter((item) => !dismissed.has(item.id))
            .map((item) => ({ ...item, isRead: read.has(item.id) ? true : item.isRead }));

          if (!serverPage) {
            const prevIds = previousIdsRef.current;
            const newItems = derivedItems.filter((item) => !prevIds.has(item.id));
            previousIdsRef.current = new Set(derivedItems.map((item) => item.id));
            setNotification(derivedItems);
            setPagination(null, null);
            void newItems;
            readyOwnerRef.current = currentAddress;
            return;
          }

          const serverItems = serverPage.items
            .map(mapApiNotificationToItem)
            .filter((item) => !dismissed.has(item.id));
          const merged = mergeNotifications(serverItems, derivedItems);
          cursorRef.current = serverPage.nextCursor;
          const prevIds = previousIdsRef.current;
          const newItems = merged.filter((item) => !prevIds.has(item.id));
          previousIdsRef.current = new Set(merged.map((item) => item.id));
          setNotification(merged);
          setPagination(serverPage.nextCursor, serverPage.nextCursor ? loadMore : null);
          void newItems;
          readyOwnerRef.current = currentAddress;
        })
        .catch(() => {
          // On failure: keep the existing list, do not clear it.
          if (addressRef.current === currentAddress && opts.initial) {
            readyOwnerRef.current = currentAddress;
          }
        })
        .finally(() => {
          inFlightRef.current = false;
        });
    },
    // vaultOverrides changes trigger a re-build via the outer effect below, not
    // through this callback. We deliberately exclude it here so the callback is
    // stable across vaultOverrides reference changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setIsLoadingMore, setNotification, setPagination],
  );

  // ── Initial load (address / isDemo / vaultOverrides change) ───────────────
  useEffect(() => {
    readyOwnerRef.current = null;
    cursorRef.current = null;
    remoteApplyingRef.current = false;
    inFlightRef.current = false;
    setNotification([]);
    setPagination(null, null);
    setIsLoadingMore(false);

    if (isDemo) {
      setNotification([...getNotifications()]);
      return;
    }
    if (!address) return;

    load({ initial: true });
  }, [address, isDemo, load, setIsLoadingMore, setNotification, setPagination, vaultOverrides]);

  // ── Interval refresh while tab is visible ─────────────────────────────────
  useEffect(() => {
    if (isDemo || !address) return;

    const startInterval = () => {
      if (intervalRef.current !== null) return;
      intervalRef.current = setInterval(() => {
        load();
      }, NOTIFICATION_REFRESH_MS);
    };

    const stopInterval = () => {
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        load();
        startInterval();
      } else {
        stopInterval();
      }
    };

    // Start now if already visible.
    if (document.visibilityState === 'visible') {
      startInterval();
    }

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      stopInterval();
    };
  }, [address, isDemo, load]);

  // ── Recovery trigger ───────────────────────────────────────────────────────
  useOnRecovered(() => {
    if (!addressRef.current || isDemoRef.current) return;
    load();
  });

  // ── Persist dismissed / read state on notification store changes ──────────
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
