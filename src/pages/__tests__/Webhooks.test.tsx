import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Webhooks from "../Webhooks";
import { LocaleProvider } from "../../i18n";
import type { WebhookSubscription } from "../../services/webhooksApi";

const apiMocks = vi.hoisted(() => ({
  apiListWebhooks: vi.fn(),
  apiCreateWebhook: vi.fn(),
  apiRotateWebhookSecret: vi.fn(),
  apiDeleteWebhook: vi.fn(),
}));

vi.mock("../../services/webhooksApi", async () => {
  const actual = await vi.importActual<typeof import("../../services/webhooksApi")>(
    "../../services/webhooksApi",
  );
  return { ...actual, ...apiMocks };
});

const subscription: WebhookSubscription = {
  id: "wh-1",
  url: "https://example.com/hooks/disciplr",
  events: ["vault.created"],
  createdAt: "2026-01-01T00:00:00.000Z",
  active: true,
};

function renderPage() {
  return render(
    <LocaleProvider>
      <Webhooks />
    </LocaleProvider>,
  );
}

describe("Webhooks page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.apiListWebhooks.mockResolvedValue([subscription]);
  });

  it("lists subscriptions with their events", async () => {
    renderPage();
    expect(await screen.findByText(subscription.url)).toBeTruthy();
    expect(screen.getAllByText("Vault created").length).toBeGreaterThan(1);
  });

  it("rejects http and private URLs before calling the API", async () => {
    renderPage();
    await screen.findByText(subscription.url);

    const urlInput = screen.getByLabelText("Endpoint URL");
    fireEvent.click(screen.getByRole("button", { name: "Create subscription" }));
    expect(screen.getByText("Enter a webhook URL.")).toBeTruthy();

    fireEvent.change(urlInput, { target: { value: "http://example.com/hook" } });
    fireEvent.click(screen.getByLabelText("Vault created"));
    fireEvent.click(screen.getByRole("button", { name: "Create subscription" }));
    expect(screen.getByText("Only https:// URLs are accepted.")).toBeTruthy();

    fireEvent.change(urlInput, { target: { value: "https://127.0.0.1/hook" } });
    fireEvent.click(screen.getByRole("button", { name: "Create subscription" }));
    expect(
      screen.getByText("Localhost and private network addresses are not allowed."),
    ).toBeTruthy();

    expect(apiMocks.apiCreateWebhook).not.toHaveBeenCalled();
  });

  it("requires at least one event", async () => {
    renderPage();
    await screen.findByText(subscription.url);
    fireEvent.change(screen.getByLabelText("Endpoint URL"), {
      target: { value: "https://example.com/new" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create subscription" }));
    expect(screen.getByText("Choose at least one event.")).toBeTruthy();
    expect(apiMocks.apiCreateWebhook).not.toHaveBeenCalled();
  });

  it("shows the new secret once and clears it on close", async () => {
    apiMocks.apiRotateWebhookSecret.mockResolvedValue("whsec_once");
    renderPage();
    await screen.findByText(subscription.url);

    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    fireEvent.click(screen.getByRole("button", { name: "Rotate secret" }));

    const secretInput = await screen.findByLabelText("Secret");
    expect((secretInput as HTMLInputElement).value).toBe("whsec_once");

    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => {
      expect(screen.queryByLabelText("Secret")).toBeNull();
    });
  });

  it("rotates and shows an inline error when it fails", async () => {
    apiMocks.apiRotateWebhookSecret.mockRejectedValue(new Error("rotate failed"));
    renderPage();
    await screen.findByText(subscription.url);

    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    fireEvent.click(screen.getByRole("button", { name: "Rotate secret" }));
    expect(await screen.findByText("rotate failed")).toBeTruthy();
  });

  it("deletes only after confirmation", async () => {
    apiMocks.apiDeleteWebhook.mockResolvedValue(undefined);
    renderPage();
    await screen.findByText(subscription.url);

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Delete webhook")).toBeTruthy();
    expect(apiMocks.apiDeleteWebhook).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(apiMocks.apiDeleteWebhook).toHaveBeenCalledWith("wh-1");
    });
    await waitFor(() => {
      expect(screen.queryByText(subscription.url)).toBeNull();
    });
  });

  it("shows a list error with a retry control", async () => {
    apiMocks.apiListWebhooks.mockRejectedValue(new Error("list failed"));
    renderPage();
    expect(await screen.findByText("list failed")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
