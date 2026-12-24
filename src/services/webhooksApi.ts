/**
 * Client for the backend webhook router (`/api/webhooks`).
 *
 * Every response is parsed before it reaches the UI: an unexpected shape turns
 * into an `ApiError` so a bad payload can never render a half-valid row. The
 * signing secret is only returned by create/rotate calls and is never stored.
 */
import { ApiError, apiRequest, isApiEnabled } from "./api";
import { normalizePublicHttpsUrl } from "../utils/url";

const ENDPOINT = "/webhooks";

/**
 * Event names the backend can deliver. The ids are the wire values; the labels
 * are the human-readable names shown in the UI.
 */
export const WEBHOOK_EVENTS = [
  { id: "vault.created", label: "Vault created" },
  { id: "vault.validated", label: "Milestone validated" },
  { id: "vault.funds_released", label: "Funds released" },
  { id: "vault.funds_redirected", label: "Funds redirected" },
  { id: "vault.deadline_approaching", label: "Vault deadline approaching" },
  { id: "vault.failed", label: "Vault failed" },
] as const satisfies ReadonlyArray<{ id: string; label: string }>;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number]["id"];

const EVENT_IDS: ReadonlySet<string> = new Set(WEBHOOK_EVENTS.map((event) => event.id));

export function isWebhookEvent(value: unknown): value is WebhookEvent {
  return typeof value === "string" && EVENT_IDS.has(value);
}

export function webhookEventLabel(event: string): string {
  return WEBHOOK_EVENTS.find((option) => option.id === event)?.label ?? event;
}

/** Header the backend uses to sign deliveries. */
export const WEBHOOK_SIGNATURE_HEADER = "X-Disciplr-Signature";

export type WebhookSubscription = {
  id: string;
  url: string;
  events: WebhookEvent[];
  createdAt: string | null;
  /** True when the backend reports the subscription as active. */
  active: boolean;
};

export type CreateWebhookInput = {
  url: string;
  events: WebhookEvent[];
};

export type CreatedWebhook = {
  subscription: WebhookSubscription;
  secret: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pick(payload: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (payload[key] !== undefined) return payload[key];
  }
  return undefined;
}

function toDateString(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  return Number.isFinite(Date.parse(value)) ? value : null;
}

function toActive(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lowered = value.toLowerCase();
    return lowered === "active" || lowered === "enabled";
  }
  return false;
}

/** Parses one subscription. Throws `ApiError` (502) on an invalid shape. */
export function mapWebhookFromApi(payload: unknown): WebhookSubscription {
  if (!isRecord(payload)) {
    throw new ApiError("Invalid webhook response.", 502);
  }
  const issues: string[] = [];
  const id = pick(payload, "id", "_id");
  const url = pick(payload, "url", "endpoint");
  const rawEvents = pick(payload, "events");
  const createdAt = pick(payload, "createdAt", "created_at");
  const active = pick(payload, "active", "status");

  if (typeof id !== "string" || id.trim() === "") {
    issues.push("id must be a non-empty string.");
  }
  if (typeof url !== "string" || normalizePublicHttpsUrl(url) === null) {
    issues.push("url must be a public https URL.");
  }
  if (!Array.isArray(rawEvents) || !rawEvents.every(isWebhookEvent)) {
    issues.push("events must be a list of known event names.");
  }
  if (createdAt !== undefined && createdAt !== null && toDateString(createdAt) === null) {
    issues.push("createdAt must be a valid timestamp when present.");
  }
  if (issues.length > 0) {
    throw new ApiError("Invalid webhook response.", 502, issues);
  }

  return {
    id: id as string,
    url: url as string,
    events: rawEvents as WebhookEvent[],
    createdAt: toDateString(createdAt),
    active: toActive(active),
  };
}

/** Accepts a bare array or a `{ webhooks: [...] }` / `{ data: [...] }` wrapper. */
export function mapWebhookListFromApi(payload: unknown): WebhookSubscription[] {
  const rawList = Array.isArray(payload)
    ? payload
    : isRecord(payload)
      ? pick(payload, "webhooks", "data", "items")
      : undefined;
  if (!Array.isArray(rawList)) {
    throw new ApiError("Invalid webhook list response.", 502);
  }
  return rawList.map(mapWebhookFromApi);
}

function readSecret(payload: unknown): string {
  const secret = isRecord(payload)
    ? pick(payload, "secret", "signing_secret", "signingSecret")
    : undefined;
  if (typeof secret !== "string" || secret.trim() === "") {
    throw new ApiError("The server did not return a signing secret.", 502);
  }
  return secret;
}

export async function apiListWebhooks(): Promise<WebhookSubscription[]> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const payload = await apiRequest<unknown>(ENDPOINT);
  return mapWebhookListFromApi(payload);
}

export async function apiGetWebhook(id: string): Promise<WebhookSubscription> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const payload = await apiRequest<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}`);
  return mapWebhookFromApi(payload);
}

export async function apiCreateWebhook(input: CreateWebhookInput): Promise<CreatedWebhook> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const url = normalizePublicHttpsUrl(input.url);
  if (url === null) {
    throw new ApiError("Enter a public https URL.", 400, [
      "url must be a public https URL.",
    ]);
  }
  if (input.events.length === 0) {
    throw new ApiError("Choose at least one event.", 400, [
      "events must not be empty.",
    ]);
  }
  const payload = await apiRequest<unknown>(ENDPOINT, {
    method: "POST",
    body: JSON.stringify({ url, events: input.events }),
  });
  const record = isRecord(payload) ? payload : {};
  // Accept both `{ webhook, secret }` and a flat subscription with `secret`.
  const subscriptionPayload = isRecord(record.webhook) ? record.webhook : record;
  return {
    subscription: mapWebhookFromApi(subscriptionPayload),
    secret: readSecret(payload),
  };
}

export async function apiRotateWebhookSecret(id: string): Promise<string> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  const payload = await apiRequest<unknown>(
    `${ENDPOINT}/${encodeURIComponent(id)}/rotate-secret`,
    { method: "POST" },
  );
  return readSecret(payload);
}

export async function apiDeleteWebhook(id: string): Promise<void> {
  if (!isApiEnabled()) throw new ApiError("API not configured", 0);
  await apiRequest<unknown>(`${ENDPOINT}/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
