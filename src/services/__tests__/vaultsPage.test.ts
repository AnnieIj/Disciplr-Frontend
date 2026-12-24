import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiListVaultsPage, buildVaultQuery } from "../api";
import { clearCache } from "../queryCache";
import { listVaultsPage, vaultsPageCacheKey } from "../vaultService";

function response(body: unknown) {
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}

describe("server-paged vaults", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.stubEnv("VITE_API", "https://api.test");
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    clearCache();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("builds the paging and sorting params", () => {
    expect(buildVaultQuery({ page: 2, pageSize: 12, sortBy: "amount", sortOrder: "desc" })).toBe(
      "?page=2&pageSize=12&sortBy=amount&sortOrder=desc",
    );
  });

  it("puts every query param in the cache key", () => {
    const base = { page: 1, pageSize: 12, sortBy: "amount", sortOrder: "asc" } as const;
    const keys = [
      base,
      { ...base, page: 2 },
      { ...base, pageSize: 24 },
      { ...base, sortBy: "createdAt" as const },
      { ...base, sortOrder: "desc" as const },
      { ...base, status: "active" },
      { ...base, creator: "GABC" },
    ].map((filter) => vaultsPageCacheKey(filter));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("reads the total from the pagination envelope", async () => {
    fetchMock.mockResolvedValue(response({ data: [], pagination: { page: 1, total: 57 } }));
    await expect(apiListVaultsPage({ page: 1, pageSize: 12 })).resolves.toEqual({ items: [], total: 57 });
  });

  it("falls back to the row count when the server returns a bare array", async () => {
    fetchMock.mockResolvedValue(response([]));
    await expect(apiListVaultsPage({ page: 1, pageSize: 12 })).resolves.toEqual({ items: [], total: 0 });
  });

  it("serves an identical page from the cache", async () => {
    fetchMock.mockResolvedValue(response({ data: [], pagination: { total: 0 } }));
    await listVaultsPage({ page: 1 });
    await listVaultsPage({ page: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
