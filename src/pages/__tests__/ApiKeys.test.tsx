import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import ApiKeys from "../ApiKeys";
import * as api from "../../services/api";

vi.mock("../../services/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../services/api")>();
  return {
    ...actual,
    apiListApiKeys: vi.fn(),
    apiCreateApiKey: vi.fn(),
    apiRotateApiKey: vi.fn(),
    apiRevokeApiKey: vi.fn(),
  };
});

function renderPage() {
  return render(
    <MemoryRouter>
      <ApiKeys />
    </MemoryRouter>,
  );
}

describe("ApiKeys page", () => {
  const activeKey: api.ApiKeyRecord = {
    id: "key-1",
    label: "Analytics Reader",
    scopes: ["analytics:read"],
    createdAt: "2026-01-01T00:00:00.000Z",
    lastUsedAt: "2026-01-10T00:00:00.000Z",
    status: "active",
  };

  const revokedKey: api.ApiKeyRecord = {
    id: "key-2",
    label: "Old Key",
    scopes: ["vaults:read"],
    createdAt: "2026-01-02T00:00:00.000Z",
    lastUsedAt: "2026-01-05T00:00:00.000Z",
    status: "revoked",
  };

  beforeEach(() => {
    vi.mocked(api.apiListApiKeys).mockResolvedValue([revokedKey, activeKey]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sorts keys by lastUsedAt newest first and disables rotate on revoked keys", async () => {
    renderPage();

    const rows = await screen.findAllByTestId(/api-key-row-/);
    expect(rows[0]).toHaveAttribute("data-testid", "api-key-row-key-1");
    expect(rows[1]).toHaveAttribute("data-testid", "api-key-row-key-2");

    const revokedRow = rows[1];
    expect(within(revokedRow).getByText("Revoked")).toBeInTheDocument();
    expect(within(revokedRow).getByRole("button", { name: /rotate/i })).toBeDisabled();
  });

  it("create shows the secret once, hides it after close, and never calls localStorage.setItem with the secret", async () => {
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");
    const secret = "dsk_live_super_secret_value_123";
    vi.mocked(api.apiCreateApiKey).mockResolvedValue({
      apiKey: {
        id: "key-3",
        label: "New Integration",
        scopes: ["analytics:read"],
        createdAt: "2026-01-15T00:00:00.000Z",
        lastUsedAt: null,
        status: "active",
      },
      secret,
    });

    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Analytics Reader");

    await user.click(screen.getByRole("button", { name: /create api key/i }));
    await user.type(screen.getByLabelText(/label/i), "New Integration");
    await user.click(screen.getByRole("button", { name: /create key/i }));

    expect(await screen.findByTestId("api-key-plaintext-secret")).toHaveTextContent(secret);

    await user.click(screen.getByRole("button", { name: /done/i }));
    await waitFor(() => {
      expect(screen.queryByTestId("api-key-plaintext-secret")).not.toBeInTheDocument();
    });

    for (const call of setItemSpy.mock.calls) {
      expect(call[1]).not.toContain(secret);
    }
  });

  it("revoke requires confirmation and updates the row", async () => {
    vi.mocked(api.apiRevokeApiKey).mockResolvedValue({
      ...activeKey,
      status: "revoked",
    });

    const user = userEvent.setup();
    renderPage();
    const activeRow = await screen.findByTestId("api-key-row-key-1");

    await user.click(within(activeRow).getByRole("button", { name: /revoke/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(api.apiRevokeApiKey).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /revoke key/i }));
    await waitFor(() => {
      expect(api.apiRevokeApiKey).toHaveBeenCalledWith("key-1");
    });

    await waitFor(() => {
      expect(within(screen.getByTestId("api-key-row-key-1")).getByText("Revoked")).toBeInTheDocument();
    });
  });

  it("shows inline error with retry when list fails", async () => {
    vi.mocked(api.apiListApiKeys)
      .mockRejectedValueOnce(new Error("Network down"))
      .mockResolvedValueOnce([activeKey]);

    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText("Network down")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(await screen.findByText("Analytics Reader")).toBeInTheDocument();
  });
});
