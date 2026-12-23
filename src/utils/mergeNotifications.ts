import type { NotificationItem } from "../Zustand/Store";
import type { ApiNotification } from "../services/api";

export type NotificationWithActivity = NotificationItem & {
  activityId?: string;
};

export function mapApiNotificationToItem(raw: ApiNotification): NotificationWithActivity {
  return {
    id: raw.id,
    type: raw.type,
    isUrgent: raw.isUrgent,
    title: raw.title,
    message: raw.message,
    timestamp: raw.timestamp,
    isRead: raw.isRead,
    category: raw.category,
    ...(raw.activityId ? { activityId: raw.activityId } : {}),
  };
}

function getActivityKey(item: NotificationWithActivity): string | null {
  if (typeof item.activityId === "string" && item.activityId.length > 0) {
    return item.activityId;
  }
  if (item.id.startsWith("activity:") && item.id.length > "activity:".length) {
    return item.id.slice("activity:".length);
  }
  return null;
}

/**
 * Merges server and derived notifications:
 * - Server wins on ID collisions.
 * - Server wins when a derived item references the same activity ID.
 * - Result is sorted newest-first by timestamp.
 */
export function mergeNotifications(
  server: ReadonlyArray<NotificationWithActivity>,
  derived: ReadonlyArray<NotificationWithActivity>,
): NotificationItem[] {
  const byId = new Map<string, NotificationWithActivity>();
  const serverActivityIds = new Set<string>();

  for (const item of server) {
    byId.set(item.id, item);
    serverActivityIds.add(item.id);
    const actKey = getActivityKey(item);
    if (actKey) serverActivityIds.add(actKey);
  }

  for (const item of derived) {
    if (byId.has(item.id)) continue;
    const actKey = getActivityKey(item);
    if (actKey && serverActivityIds.has(actKey)) continue;
    byId.set(item.id, item);
  }

  return [...byId.values()].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

/**
 * Appends incoming notifications to existing ones without introducing duplicate IDs.
 */
export function appendUniqueNotifications(
  existing: ReadonlyArray<NotificationItem>,
  incoming: ReadonlyArray<NotificationItem>,
): NotificationItem[] {
  const seen = new Set(existing.map((item) => item.id));
  const result = [...existing];
  for (const item of incoming) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
  }
  return result;
}
