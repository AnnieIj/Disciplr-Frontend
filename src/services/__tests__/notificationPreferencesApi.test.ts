import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiPutNotificationPreferences,
  mapNotificationPreferencesFromApi,
  mapNotificationPreferencesToApi,
} from "../notificationPreferencesApi";

const serverPreferences = {
  timezone: "America/Los_Angeles",
  quiet_hours_enabled: true,
  quiet_hours_start: "22:00",
  quiet_hours_end: "07:00",
  updated_at: "2026-12-22T10:00:00.000Z",
};

describe("notification preferences API mapping", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.stubEnv("VITE_API", "https://api.test/api");
    fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: serverPreferences }),
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("round-trips enabled overnight quiet hours using the API field names", () => {
    const mapped = mapNotificationPreferencesFromApi(serverPreferences);
    expect(mapped).toEqual({
      timezone: "America/Los_Angeles",
      quietHours: { enabled: true, start: "22:00", end: "07:00" },
      updatedAt: "2026-12-22T10:00:00.000Z",
    });
    expect(
      mapNotificationPreferencesToApi({
        timezone: mapped.timezone,
        quietHours: mapped.quietHours,
      }),
    ).toEqual({
      timezone: "America/Los_Angeles",
      quiet_hours_enabled: true,
      quiet_hours_start: "22:00",
      quiet_hours_end: "07:00",
    });
  });

  it("rejects invalid quiet-hours times", () => {
    expect(() =>
      mapNotificationPreferencesFromApi({
        ...serverPreferences,
        quiet_hours_start: "25:00",
      }),
    ).toThrow(/Invalid notification preferences response/);
  });

  it("sends a mapped PUT request to the authenticated preferences endpoint", async () => {
    await apiPutNotificationPreferences({
      timezone: "America/Los_Angeles",
      quietHours: { enabled: true, start: "22:00", end: "07:00" },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test/api/users/me/notification-preferences",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({
          timezone: "America/Los_Angeles",
          quiet_hours_enabled: true,
          quiet_hours_start: "22:00",
          quiet_hours_end: "07:00",
        }),
      }),
    );
  });
});
