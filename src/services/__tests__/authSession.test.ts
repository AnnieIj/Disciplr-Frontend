import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetAuthSessionForTests,
  clearTokens,
  getAccessToken,
  refreshOnce,
  setTokens,
} from "../authSession";
import { ApiError, apiStats } from "../api";

describe("authSession", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.stubEnv("VITE_API", "https://api.test/");
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    __resetAuthSessionForTests();
    clearTokens();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    __resetAuthSessionForTests();
  });

  it("attaches bearer header after setTokens", async () => {
    setTokens({ accessToken: "acc1", refreshToken: "ref1" }, "GADDR");
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ data: { ok: true } }),
    });

    await apiStats();

    const [, init] = fetchMock.mock.calls[0];
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer acc1");
  });

  it("coalesces concurrent 401s into one refresh and retries", async () => {
    setTokens({ accessToken: "stale", refreshToken: "ref1" }, "GADDR");

    // 3 original calls -> 401
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 401, json: () => Promise.resolve({ error: "unauth" }) })
      .mockResolvedValueOnce({ ok: false, status: 401, json: () => Promise.resolve({ error: "unauth" }) })
      .mockResolvedValueOnce({ ok: false, status: 401, json: () => Promise.resolve({ error: "unauth" }) })
      // single refresh
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ data: { accessToken: "newAcc", refreshToken: "newRef" } }),
      })
      // 3 retries
      .mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.resolve({ data: { n: 1 } }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.resolve({ data: { n: 2 } }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.resolve({ data: { n: 3 } }) });

    const results = await Promise.all([apiStats(), apiStats(), apiStats()]);
    expect(results).toHaveLength(3);

    const refreshCalls = fetchMock.mock.calls.filter(([url]) => String(url).includes("/api/auth/refresh"));
    expect(refreshCalls).toHaveLength(1);
    expect(getAccessToken()).toBe("newAcc");
  });

  it("clears tokens and rejects with ApiError 401 when refresh fails", async () => {
    setTokens({ accessToken: "stale", refreshToken: "ref1" }, "GADDR");
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 401, json: () => Promise.resolve({ error: "unauth" }) })
      .mockResolvedValueOnce({ ok: false, status: 401, json: () => Promise.resolve({ error: "bad refresh" }) });

    await expect(apiStats()).rejects.toSatisfy(
      (err: unknown) => err instanceof ApiError && err.status === 401,
    );
    expect(getAccessToken()).toBeNull();
  });
});
