import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  apiListActivity,
  apiListTransactions,
  apiListVaults,
  apiStats,
  getRawApiBase,
  walletHeaders,
} from "../api";
import { useConnectivityStore } from "../connectivity";
import {
  __resetSessionForTests,
  __setSessionForTests,
} from "../../Zustand/sessionBoundary";
import { setDemoMode } from "../demoMode";
import { logger } from "../../utils/logger";
import type { WalletNetwork } from "../../context/WalletContext";

const VALID_STELLAR_ADDRESS =
  "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ";

describe("api request()", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let reportApiFailureSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.stubEnv("VITE_API", "https://api.test/");
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    useConnectivityStore.getState().reset();
    reportApiFailureSpy = vi
      .spyOn(useConnectivityStore.getState(), "reportApiFailure")
      .mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    useConnectivityStore.getState().reset();
    __resetSessionForTests();
    setDemoMode(false);
  });

  it("throws ApiError with status 0 and 'API not configured' when VITE_API is unset", async () => {
    vi.stubEnv("VITE_API", "");

    await expect(apiStats()).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 0 &&
        err.message === "API not configured",
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(reportApiFailureSpy).not.toHaveBeenCalled();
  });

  it("throws ApiError with status 0 and calls reportApiFailure(0) on network failure", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await expect(apiStats()).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 0 &&
        err.message === "Could not reach the Disciplr API.",
    );
    expect(reportApiFailureSpy).toHaveBeenCalledTimes(1);
    expect(reportApiFailureSpy).toHaveBeenCalledWith(0);
  });

  it("rethrows AbortError unchanged and does not report failure", async () => {
    const abortError = new DOMException("The operation was aborted.", "AbortError");
    const controller = new AbortController();
    controller.abort(abortError);
    fetchMock.mockRejectedValueOnce(abortError);

    let caught: unknown;
    try {
      await apiListVaults(undefined, controller.signal);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBe(abortError);
    expect(reportApiFailureSpy).not.toHaveBeenCalled();
  });

  // GETs retry on 5xx (fetchWithPolicy), so every attempt must see the same response.
  it("reports failure with status 500 on 500 response and 503 on 503 response", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ error: "internal error" }),
    });

    await expect(apiStats()).rejects.toMatchObject({
      status: 500,
      message: "internal error",
    });
    expect(reportApiFailureSpy).toHaveBeenCalledWith(500);

    reportApiFailureSpy.mockClear();

    fetchMock.mockResolvedValue({
      ok: false,
      status: 503,
      json: () => Promise.resolve({ error: "down" }),
    });

    await expect(apiStats()).rejects.toMatchObject({
      status: 503,
      message: "down",
    });
    expect(reportApiFailureSpy).toHaveBeenCalledWith(503);
  });

  it("does not report failure on 404 response", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: () => Promise.resolve({ error: "Not found" }),
    });

    await expect(apiStats()).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 404 &&
        err.message === "Not found",
    );
    expect(reportApiFailureSpy).not.toHaveBeenCalled();
  });

  it("builds ApiError message from error plus details and preserves details array", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: () => Promise.resolve({ error: "x", details: ["a", "b"] }),
    });

    await expect(apiStats()).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 400 &&
        err.message === "x: a: b" &&
        err.serverError === "x" &&
        Array.isArray(err.details) &&
        err.details.length === 2 &&
        err.details[0] === "a" &&
        err.details[1] === "b",
    );
  });

  it("falls back to 'HTTP <status>' when error body is non-JSON", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 502,
      json: () => Promise.reject(new SyntaxError("Unexpected token < in JSON")),
    });

    await expect(apiStats()).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 502 &&
        err.message === "HTTP 502" &&
        err.details.length === 0,
    );
    expect(reportApiFailureSpy).toHaveBeenCalledWith(502);
  });

  it("normalises trailing slashes in VITE_API via getRawApiBase", async () => {
    vi.stubEnv("VITE_API", "  https://api.test///  ");
    expect(getRawApiBase()).toBe("https://api.test");

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          data: {
            totalVaults: 0,
            active: 0,
            completed: 0,
            failed: 0,
            totalLocked: 0,
            totalReleased: 0,
            totalRedirected: 0,
            successRate: null,
          },
        }),
    });

    await apiStats();
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test/stats",
      expect.objectContaining({
        headers: { "content-type": "application/json" },
      }),
    );
  });

  it("sends x-network-id: testnet and x-wallet-address for a connected TESTNET session on /transactions", async () => {
    __setSessionForTests({
      address: VALID_STELLAR_ADDRESS,
      network: "TESTNET",
    });
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ data: [] }),
    });

    await apiListTransactions();

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test/transactions",
      expect.objectContaining({
        headers: {
          "content-type": "application/json",
          "x-wallet-address": VALID_STELLAR_ADDRESS,
          "x-network-id": "testnet",
        },
      }),
    );
  });

  it("sends x-network-id: mainnet for a connected PUBLIC session and omits headers on /vaults in apiListActivity", async () => {
    __setSessionForTests({
      address: VALID_STELLAR_ADDRESS,
      network: "PUBLIC",
    });
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ data: [] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ data: [] }),
      });

    await apiListActivity();

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test/transactions",
      expect.objectContaining({
        headers: {
          "content-type": "application/json",
          "x-wallet-address": VALID_STELLAR_ADDRESS,
          "x-network-id": "mainnet",
        },
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test/vaults",
      expect.objectContaining({
        headers: { "content-type": "application/json" },
      }),
    );
  });

  it("sends neither wallet header when disconnected", async () => {
    __resetSessionForTests();
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ data: [] }),
    });

    await apiListTransactions();

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test/transactions",
      expect.objectContaining({
        headers: { "content-type": "application/json" },
      }),
    );
  });

  it("omits wallet headers in demo mode and fixture mode", () => {
    __setSessionForTests({
      address: VALID_STELLAR_ADDRESS,
      network: "TESTNET",
    });

    setDemoMode(true);
    expect(walletHeaders()).toEqual({});

    setDemoMode(false);
    vi.stubEnv("VITE_API", "");
    expect(walletHeaders()).toEqual({});
  });

  it("omits x-wallet-address when invalid and x-network-id when unknown", () => {
    __setSessionForTests({
      address: "not-a-stellar-address",
      network: "TESTNET",
    });
    expect(walletHeaders()).toEqual({ "x-network-id": "testnet" });

    __setSessionForTests({
      address: VALID_STELLAR_ADDRESS,
      network: "FUTURENET" as WalletNetwork,
    });
    expect(walletHeaders()).toEqual({
      "x-wallet-address": VALID_STELLAR_ADDRESS,
    });
  });

  it("maps a 400 wrong-network response to the network mismatch message", async () => {
    __setSessionForTests({
      address: VALID_STELLAR_ADDRESS,
      network: "PUBLIC",
    });
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: () =>
        Promise.resolve({ error: "Invalid network identifier (wrong-network)" }),
    });

    await expect(apiListTransactions()).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 400 &&
        err.message.includes("Wrong wallet network.") &&
        err.message.includes("Mainnet") &&
        err.message.includes("Testnet"),
    );
  });

  it("never logs wallet or network headers when building or sending requests", async () => {
    const infoSpy = vi.spyOn(logger, "info").mockImplementation(() => {});
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    __setSessionForTests({
      address: VALID_STELLAR_ADDRESS,
      network: "TESTNET",
    });
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ data: [] }),
    });

    await apiListTransactions();

    for (const spy of [infoSpy, warnSpy, errorSpy, logSpy]) {
      const serialized = JSON.stringify(spy.mock.calls);
      expect(serialized).not.toContain("x-wallet-address");
      expect(serialized).not.toContain("x-network-id");
      expect(serialized).not.toContain(VALID_STELLAR_ADDRESS);
    }
  });
});
