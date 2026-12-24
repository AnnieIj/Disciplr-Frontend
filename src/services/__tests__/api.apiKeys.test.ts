import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  API_SCOPES,
  apiCreateApiKey,
  apiListApiKeys,
  apiRevokeApiKey,
  apiRotateApiKey,
  parseApiKeyList,
  parseApiKeyWithSecret,
} from "../api";

describe("api.apiKeys", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.stubEnv("VITE_API", "https://api.example.com");
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("exposes typed API_SCOPES constant", () => {
    expect(API_SCOPES).toEqual(["analytics:read", "vaults:read", "vaults:write"]);
  });

  it("parses valid API key list and rejects invalid payloads", () => {
    const valid = parseApiKeyList({
      apiKeys: [
        {
          id: "k1",
          label: "Prod",
          scopes: ["analytics:read"],
          createdAt: "2026-01-01T00:00:00.000Z",
          lastUsedAt: null,
          status: "active",
        },
      ],
    });
    expect(valid.ok).toBe(true);

    const invalid = parseApiKeyList({ apiKeys: [{ id: "" }] });
    expect(invalid.ok).toBe(false);
  });

  it("parses API key with plaintext secret and rejects missing secret", () => {
    const valid = parseApiKeyWithSecret({
      apiKey: {
        id: "k1",
        label: "Prod",
        scopes: ["analytics:read"],
        createdAt: "2026-01-01T00:00:00.000Z",
        lastUsedAt: null,
        status: "active",
      },
      secret: "dsk_live_secret",
    });
    expect(valid.ok).toBe(true);

    const missingSecret = parseApiKeyWithSecret({
      apiKey: {
        id: "k1",
        label: "Prod",
        scopes: ["analytics:read"],
        createdAt: "2026-01-01T00:00:00.000Z",
        lastUsedAt: null,
        status: "active",
      },
    });
    expect(missingSecret.ok).toBe(false);
  });

  it("calls list, create, rotate, and revoke endpoints", async () => {
    const keyRecord = {
      id: "k1",
      label: "CI",
      scopes: ["analytics:read"],
      createdAt: "2026-01-01T00:00:00.000Z",
      lastUsedAt: null,
      status: "active",
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ apiKeys: [keyRecord] }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ apiKey: keyRecord, secret: "dsk_created" }), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ apiKey: keyRecord, secret: "dsk_rotated" }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ apiKey: { ...keyRecord, status: "revoked" } }), { status: 200 }),
      );
    globalThis.fetch = fetchMock;

    const list = await apiListApiKeys();
    expect(list).toHaveLength(1);

    const created = await apiCreateApiKey({ label: "CI", scopes: ["analytics:read"] });
    expect(created.secret).toBe("dsk_created");

    const rotated = await apiRotateApiKey("k1");
    expect(rotated.secret).toBe("dsk_rotated");

    const revoked = await apiRevokeApiKey("k1");
    expect(revoked.status).toBe("revoked");
  });
});
