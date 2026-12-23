import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  FALLBACK_ACTIVITY_TYPE,
  apiGetVault,
  apiGetOrgAnalytics,
  apiGetOrgRisk,
  apiListActivity,
  apiListVaults,
  apiStats,
  parseApiActivity,
  parseApiMilestone,
  parseApiOrgAnalytics,
  parseApiOrgRiskAnalytics,
  parseApiStats,
  parseApiVault,
  toVault,
  type ApiVault,
} from "../api";
import { logger } from "../../utils/logger";

function makeRawVault(overrides: Record<string, unknown> = {}) {
  return {
    id: "vault-1",
    name: "Valid Vault",
    creator: "GCREATOR",
    amount: "250.5",
    status: "active",
    startDate: "2026-10-01T00:00:00.000Z",
    endDate: "2026-12-01T00:00:00.000Z",
    verifier: "GVERIFIER",
    successDestination: "GSUCCESS",
    failureDestination: "GFAILURE",
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-01T00:00:00.000Z",
    milestones: [
      {
        id: "m-1",
        title: "Milestone 1",
        amount: "250.5",
        dueDate: "2026-11-01T00:00:00.000Z",
        status: "pending",
      },
    ],
    ...overrides,
  };
}

function makeRawActivity(overrides: Record<string, unknown> = {}) {
  return {
    id: "act-1",
    type: "create",
    vaultId: "vault-1",
    amount: "100",
    status: "confirmed",
    hash: "abc123456789",
    memo: "Initial deposit",
    createdAt: "2026-10-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeRawStats(overrides: Record<string, unknown> = {}) {
  return {
    totalVaults: 5,
    active: 2,
    completed: 2,
    failed: 1,
    totalLocked: 1000,
    totalReleased: 500,
    totalRedirected: 250,
    successRate: 66.7,
    ...overrides,
  };
}

function apiResponse(data: unknown) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ data }),
  } as Response;
}

describe("api.ts runtime validation guards", () => {
  it("parseApiVault accepts a valid vault and treats missing milestones as []", () => {
    const raw = makeRawVault();
    delete (raw as Record<string, unknown>).milestones;

    const result = parseApiVault(raw);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.milestones).toEqual([]);
    }
  });

  it("parseApiVault rejects non-numeric amount with issues", () => {
    const result = parseApiVault(makeRawVault({ amount: "abc" }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.length).toBeGreaterThan(0);
    }
  });

  it("parseApiMilestone rejects malformed milestone objects", () => {
    expect(parseApiMilestone(null).ok).toBe(false);
    expect(parseApiMilestone({ id: "m1", title: "T", amount: "bad", dueDate: "", status: "pending" }).ok).toBe(false);
  });

  it("parseApiActivity accepts unknown type strings for fallback mapping and rejects NaN amounts", () => {
    expect(parseApiActivity(makeRawActivity({ type: "weird" })).ok).toBe(true);
    expect(parseApiActivity(makeRawActivity({ amount: "not-a-number" })).ok).toBe(false);
    const withFee = parseApiActivity(makeRawActivity({ amount: "0.1234567", fee: "0.0000001" }));
    expect(withFee.ok && withFee.value.amount).toBe("0.1234567");
    expect(withFee.ok && withFee.value.fee).toBe("0.0000001");
  });

  it("parseApiStats validates numeric fields and nullable successRate", () => {
    expect(parseApiStats(makeRawStats()).ok).toBe(true);
    expect(parseApiStats(makeRawStats({ successRate: null })).ok).toBe(true);
    expect(parseApiStats(makeRawStats({ totalVaults: "5" })).ok).toBe(false);
  });

  it("parses organization analytics ratios and rejects invalid percentages", () => {
    const raw = {
      orgId: "org-1",
      analytics: {
        totalCapital: "1200.5",
        successRate: 0.75,
        activeVaults: 1,
        completedVaults: 3,
        failedVaults: 1,
      },
      teamPerformance: [
        { creator: "GCREATOR", vaultCount: 2, totalAmount: "500", successRate: 0.5 },
      ],
      generatedAt: "2026-12-23T00:00:00.000Z",
    };

    expect(parseApiOrgAnalytics(raw).ok).toBe(true);
    expect(parseApiOrgAnalytics({
      ...raw,
      analytics: { ...raw.analytics, successRate: 75 },
    }).ok).toBe(false);
  });

  it("parses organization risk analytics", () => {
    expect(parseApiOrgRiskAnalytics({
      orgId: "org-1",
      generatedAt: "2026-12-23T00:00:00.000Z",
      range: { startDate: "2026-11-23T00:00:00.000Z", endDate: "2026-12-23T00:00:00.000Z" },
      analytics: {
        totalVaults: 5,
        activeVaults: 1,
        resolvedVaults: 4,
        slashedVaults: 1,
        slashRate: 0.25,
        capitalAtRisk: "500",
      },
    }).ok).toBe(true);
  });
});

describe("toVault safety", () => {
  it("never throws when milestones is missing and yields milestones: []", () => {
    const raw = makeRawVault() as unknown as ApiVault;
    delete (raw as unknown as Record<string, unknown>).milestones;

    const vault = toVault(raw);
    expect(vault.milestones).toEqual([]);
  });

  it("never emits NaN amounts and maps unknown activity types to fallback", () => {
    const raw = makeRawVault({
      amount: "abc",
      activity: [makeRawActivity({ type: "weird", amount: "xyz" })],
    }) as unknown as ApiVault;

    const vault = toVault(raw);
    expect(Number.isNaN(vault.amount)).toBe(false);
    expect(vault.amount).toBe(0);
    expect(vault.transactions[0].type).toBe(FALLBACK_ACTIVITY_TYPE);
    expect(Number.isNaN(vault.transactions[0].amount)).toBe(false);
    expect(vault.transactions[0].amount).toBe(0);
  });
});

describe("API readers runtime validation", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.stubEnv("VITE_API", "https://api.example.test/api");
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("apiListVaults drops vault with amount: 'abc' while keeping a valid neighbour and logging via logger", async () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    fetchMock.mockResolvedValue(
      apiResponse([
        makeRawVault({ id: "bad-vault", amount: "abc" }),
        makeRawVault({ id: "good-vault", amount: "500" }),
      ]),
    );

    const vaults = await apiListVaults();
    expect(vaults.map((v) => v.id)).toEqual(["good-vault"]);
    expect(vaults[0].amount).toBe(500);
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it("apiListVaults rejects { data: 'oops' } with ApiError (status 502)", async () => {
    fetchMock.mockResolvedValue(apiResponse("oops"));

    await expect(apiListVaults()).rejects.toMatchObject({
      name: "ApiError",
      status: 502,
    });
  });

  it("apiGetVault rejects { data: 'oops' } with ApiError (status 502)", async () => {
    fetchMock.mockResolvedValue(apiResponse("oops"));

    await expect(apiGetVault("vault-1")).rejects.toBeInstanceOf(ApiError);
    await expect(apiGetVault("vault-1")).rejects.toMatchObject({ status: 502 });
  });

  it("apiListActivity maps type: 'weird' to the documented fallback and rejects { data: 'oops' } with ApiError", async () => {
    fetchMock
      .mockResolvedValueOnce(apiResponse([makeRawActivity({ id: "act-weird", type: "weird" })]))
      .mockResolvedValueOnce(apiResponse([makeRawVault({ id: "vault-1" })]));

    const activities = await apiListActivity();
    expect(activities).toHaveLength(1);
    expect(activities[0].type).toBe(FALLBACK_ACTIVITY_TYPE);
    expect(activities[0].fee).toBeNull();
    expect(activities[0].amountExact).toBe("100");

    fetchMock
      .mockResolvedValueOnce(apiResponse("oops"))
      .mockResolvedValueOnce(apiResponse([]));

    await expect(apiListActivity()).rejects.toMatchObject({
      name: "ApiError",
      status: 502,
    });
  });

  it("apiStats rejects { data: 'oops' } with ApiError (status 502)", async () => {
    fetchMock.mockResolvedValue(apiResponse("oops"));

    await expect(apiStats()).rejects.toMatchObject({
      name: "ApiError",
      status: 502,
    });

    it("reads direct organization analytics responses and applies risk date bounds", async () => {
      const directResponse = (data: unknown) => ({
        ok: true,
        status: 200,
        json: async () => data,
      }) as Response;
      fetchMock
        .mockResolvedValueOnce(directResponse({
          orgId: "org-1",
          analytics: { totalCapital: "1200", successRate: 1, activeVaults: 1, completedVaults: 1, failedVaults: 0 },
          teamPerformance: [],
          generatedAt: "2026-12-23T00:00:00.000Z",
        }))
        .mockResolvedValueOnce(directResponse({
          orgId: "org-1",
          generatedAt: "2026-12-23T00:00:00.000Z",
          range: { startDate: "2026-12-01T00:00:00.000Z", endDate: "2026-12-23T23:59:59.999Z" },
          analytics: { totalVaults: 1, activeVaults: 0, resolvedVaults: 1, slashedVaults: 0, slashRate: 0, capitalAtRisk: "0" },
        }));

      await expect(apiGetOrgAnalytics("org-1")).resolves.toMatchObject({ orgId: "org-1" });
      await expect(apiGetOrgRisk("org-1", {
        from: "2026-12-01T00:00:00.000Z",
        to: "2026-12-23T23:59:59.999Z",
      })).resolves.toMatchObject({ orgId: "org-1" });

      expect(fetchMock.mock.calls[0][0]).toBe("https://api.example.test/api/organizations/org-1/analytics");
      expect(String(fetchMock.mock.calls[1][0])).toContain("startDate=2026-12-01T00%3A00%3A00.000Z");
      expect(String(fetchMock.mock.calls[1][0])).toContain("endDate=2026-12-23T23%3A59%3A59.999Z");
    });
  });
});
