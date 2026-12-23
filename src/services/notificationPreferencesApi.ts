import { ApiError, apiRequest, isApiEnabled } from "./api";
import { isValidQuietHoursRange } from "../utils/quietHours";

const ENDPOINT = "/users/me/notification-preferences";

export type NotificationPreferencesApiValues = {
  timezone: string;
  quietHours: {
    enabled: boolean;
    start: string;
    end: string;
  };
};

export type ServerNotificationPreferences = NotificationPreferencesApiValues & {
  updatedAt: string | null;
};

type NotificationPreferencesApiPayload = {
  timezone: string;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
  updated_at?: string;
};

export function getDetectedTimeZone(): string {
  try {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidIanaTimeZone(detected) ? detected : "UTC";
  } catch {
    return "UTC";
  }
}

export function isValidIanaTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.trim() !== value || value.length === 0) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function mapNotificationPreferencesFromApi(
  payload: unknown,
): ServerNotificationPreferences {
  if (!isRecord(payload)) {
    throw new ApiError("Invalid notification preferences response.", 502);
  }
  const { timezone, quiet_hours_enabled, quiet_hours_start, quiet_hours_end, updated_at } =
    payload;
  const issues: string[] = [];
  if (!isValidIanaTimeZone(timezone)) issues.push("timezone must be a valid IANA time zone.");
  if (typeof quiet_hours_enabled !== "boolean") {
    issues.push("quiet_hours_enabled must be a boolean.");
  }
  if (
    typeof quiet_hours_start !== "string" ||
    typeof quiet_hours_end !== "string" ||
    !isValidQuietHoursRange(
      typeof quiet_hours_start === "string" ? quiet_hours_start : "",
      typeof quiet_hours_end === "string" ? quiet_hours_end : "",
    )
  ) {
    issues.push("quiet-hours start and end must be different valid HH:MM times.");
  }
  if (
    updated_at !== undefined &&
    (typeof updated_at !== "string" || !Number.isFinite(Date.parse(updated_at)))
  ) {
    issues.push("updated_at must be a valid timestamp when present.");
  }
  if (issues.length > 0) {
    throw new ApiError("Invalid notification preferences response.", 502, issues);
  }
  return {
    timezone: timezone as string,
    quietHours: {
      enabled: quiet_hours_enabled as boolean,
      start: quiet_hours_start as string,
      end: quiet_hours_end as string,
    },
    updatedAt: typeof updated_at === "string" ? updated_at : null,
  };
}

export function mapNotificationPreferencesToApi(
  values: NotificationPreferencesApiValues,
): NotificationPreferencesApiPayload {
  if (!isValidIanaTimeZone(values.timezone)) {
    throw new ApiError("Please select a valid time zone.", 400, [
      "timezone must be a valid IANA time zone.",
    ]);
  }
  if (!isValidQuietHoursRange(values.quietHours.start, values.quietHours.end)) {
    throw new ApiError("Quiet-hours times must be valid and different.", 400, [
      "quiet_hours_start and quiet_hours_end must be different valid HH:MM times.",
    ]);
  }
  return {
    timezone: values.timezone,
    quiet_hours_enabled: values.quietHours.enabled,
    quiet_hours_start: values.quietHours.start,
    quiet_hours_end: values.quietHours.end,
  };
}

export async function apiGetNotificationPreferences(): Promise<ServerNotificationPreferences> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const payload = await apiRequest<unknown>(ENDPOINT);
  return mapNotificationPreferencesFromApi(payload);
}

export async function apiPutNotificationPreferences(
  values: NotificationPreferencesApiValues,
): Promise<ServerNotificationPreferences> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const body = mapNotificationPreferencesToApi(values);
  const payload = await apiRequest<unknown>(ENDPOINT, {
    method: "PUT",
    body: JSON.stringify(body),
  });
  return payload === undefined || payload === null
    ? { ...values, quietHours: { ...values.quietHours }, updatedAt: null }
    : mapNotificationPreferencesFromApi(payload);
}

export async function apiDeleteNotificationPreferences(): Promise<void> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  await apiRequest<unknown>(ENDPOINT, { method: "DELETE" });
}
