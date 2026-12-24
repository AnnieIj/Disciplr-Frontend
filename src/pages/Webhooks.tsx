import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import FocusTrap from "focus-trap-react";
import { Copy, ExternalLink, RefreshCw, Trash2, X } from "lucide-react";
import { Text } from "../components/Text";
import { ConfirmationModal } from "../components/ConfirmationModal";
import { WebhookSecretDialog } from "../components/WebhookSecretDialog";
import { useCopyToClipboard } from "../hooks/useCopyToClipboard";
import { ApiError } from "../services/api";
import {
  WEBHOOK_EVENTS,
  WEBHOOK_SIGNATURE_HEADER,
  apiCreateWebhook,
  apiDeleteWebhook,
  apiListWebhooks,
  apiRotateWebhookSecret,
  webhookEventLabel,
  type WebhookEvent,
  type WebhookSubscription,
} from "../services/webhooksApi";
import { normalizePublicHttpsUrl } from "../utils/url";

const SAMPLE_PAYLOAD = JSON.stringify(
  {
    event: "vault.created",
    deliveredAt: "2026-01-01T00:00:00.000Z",
    data: { vaultId: "vlt_123", amount: "250.00", status: "active" },
  },
  null,
  2,
);

function describeError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return "The API is not configured. Set VITE_API before you manage webhooks.";
    }
    if (error.message) return error.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/** Returns a user-facing message, or null when the URL is acceptable. */
function validateWebhookUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "Enter a webhook URL.";
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return "Enter a valid URL, for example https://example.com/hooks/disciplr.";
  }
  if (parsed.protocol !== "https:") {
    return "Only https:// URLs are accepted.";
  }
  if (normalizePublicHttpsUrl(trimmed) === null) {
    return "Localhost and private network addresses are not allowed.";
  }
  return null;
}

export default function Webhooks() {
  const [items, setItems] = useState<WebhookSubscription[]>([]);
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading");
  const [listError, setListError] = useState<string | null>(null);

  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [events, setEvents] = useState<WebhookEvent[]>([]);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);
  const [secretDialog, setSecretDialog] = useState<{ secret: string; title: string } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<WebhookSubscription | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { status: copyStatus, copy } = useCopyToClipboard();

  const loadWebhooks = useCallback(async () => {
    setListState("loading");
    setListError(null);
    try {
      const next = await apiListWebhooks();
      setItems(next);
      setListState("ready");
    } catch (error) {
      setItems([]);
      setListState("error");
      setListError(describeError(error, "Webhooks could not be loaded."));
    }
  }, []);

  useEffect(() => {
    void loadWebhooks();
  }, [loadWebhooks]);

  const detail = useMemo(
    () => (detailId ? items.find((item) => item.id === detailId) ?? null : null),
    [detailId, items],
  );

  function toggleEvent(event: WebhookEvent) {
    setEventsError(null);
    setEvents((current) =>
      current.includes(event) ? current.filter((value) => value !== event) : [...current, event],
    );
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextUrlError = validateWebhookUrl(url);
    setUrlError(nextUrlError);
    const nextEventsError = events.length === 0 ? "Choose at least one event." : null;
    setEventsError(nextEventsError);
    setCreateError(null);
    if (nextUrlError || nextEventsError) return;

    setCreating(true);
    try {
      const created = await apiCreateWebhook({ url, events });
      setItems((current) => [created.subscription, ...current]);
      setUrl("");
      setEvents([]);
      setSecretDialog({ secret: created.secret, title: "Webhook created" });
    } catch (error) {
      setCreateError(describeError(error, "The webhook could not be created."));
    } finally {
      setCreating(false);
    }
  }

  async function handleRotate(item: WebhookSubscription) {
    setRotating(true);
    setRotateError(null);
    try {
      const secret = await apiRotateWebhookSecret(item.id);
      setSecretDialog({ secret, title: "New signing secret" });
    } catch (error) {
      setRotateError(describeError(error, "The secret could not be rotated."));
    } finally {
      setRotating(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiDeleteWebhook(deleteTarget.id);
      setItems((current) => current.filter((item) => item.id !== deleteTarget.id));
      if (detailId === deleteTarget.id) setDetailId(null);
      setDeleteTarget(null);
    } catch (error) {
      setDeleteError(describeError(error, "The webhook could not be deleted."));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <Text role="title" as="h1">
          Webhooks
        </Text>
        <Text role="body" as="p" className="text-[var(--muted)]">
          Subscribe an HTTPS endpoint to vault events. Disciplr signs each delivery with{" "}
          <code>{WEBHOOK_SIGNATURE_HEADER}</code>.
        </Text>
      </header>

      <section
        aria-labelledby="webhook-create-title"
        className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-4"
      >
        <Text role="title" as="h2" id="webhook-create-title">
          Add a subscription
        </Text>
        <form onSubmit={handleCreate} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-2">
            <label htmlFor="webhook-url" className="text-sm font-semibold text-[var(--text)]">
              Endpoint URL
            </label>
            <input
              id="webhook-url"
              name="webhook-url"
              type="url"
              inputMode="url"
              placeholder="https://example.com/hooks/disciplr"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setUrlError(null);
                setCreateError(null);
              }}
              aria-invalid={urlError !== null}
              aria-describedby={urlError ? "webhook-url-error" : undefined}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-[var(--text)]"
            />
            {urlError && (
              <p
                id="webhook-url-error"
                role="alert"
                className="text-sm"
                style={{ color: "var(--danger-text)" }}
              >
                {urlError}
              </p>
            )}
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-semibold text-[var(--text)] mb-2">Events</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {WEBHOOK_EVENTS.map((option) => (
                <label key={option.id} className="flex items-center gap-2 text-sm text-[var(--text)]">
                  <input
                    type="checkbox"
                    checked={events.includes(option.id)}
                    onChange={() => toggleEvent(option.id)}
                  />
                  {option.label}
                </label>
              ))}
            </div>
            {eventsError && (
              <p role="alert" className="text-sm" style={{ color: "var(--danger-text)" }}>
                {eventsError}
              </p>
            )}
          </fieldset>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg px-5 py-2 text-sm font-bold disabled:opacity-60"
              style={{ background: "var(--accent)", color: "var(--accent-fg)" }}
            >
              {creating ? "Creating..." : "Create subscription"}
            </button>
            {createError && (
              <p role="alert" className="text-sm" style={{ color: "var(--danger-text)" }}>
                {createError}
              </p>
            )}
          </div>
        </form>
      </section>

      <section aria-labelledby="webhook-list-title" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <Text role="title" as="h2" id="webhook-list-title">
            Subscriptions
          </Text>
          <button
            type="button"
            onClick={() => void loadWebhooks()}
            disabled={listState === "loading"}
            className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium disabled:opacity-60"
          >
            <RefreshCw size={16} aria-hidden="true" />
            Refresh
          </button>
        </div>

        {listState === "loading" && (
          <p role="status" className="text-sm text-[var(--muted)]">
            Loading webhooks...
          </p>
        )}

        {listState === "error" && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm"
            style={{ borderColor: "var(--danger)", color: "var(--danger-text)" }}
          >
            <span>{listError}</span>
            <button
              type="button"
              onClick={() => void loadWebhooks()}
              className="rounded border border-current px-2 py-1 font-medium"
            >
              Try again
            </button>
          </div>
        )}

        {listState === "ready" && items.length === 0 && (
          <p className="text-sm text-[var(--muted)]">
            No webhook subscriptions yet. Create one above to start receiving events.
          </p>
        )}

        {listState === "ready" && items.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-[var(--surface-raised)] text-[var(--muted)]">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">URL</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Events</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Created</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-t border-[var(--border)]">
                    <td className="px-4 py-3 break-all">{item.url}</td>
                    <td className="px-4 py-3">{item.events.map(webhookEventLabel).join(", ")}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="rounded-full px-2 py-1 text-xs font-semibold"
                        style={{
                          background: item.active ? "var(--success-transparent)" : "var(--surface-raised)",
                          color: item.active ? "var(--success-text)" : "var(--muted)",
                        }}
                      >
                        {item.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailId(item.id);
                            setRotateError(null);
                          }}
                          className="rounded border border-[var(--border)] px-2 py-1 font-medium"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(item);
                          }}
                          className="flex items-center gap-1 rounded border border-[var(--border)] px-2 py-1 font-medium"
                          style={{ color: "var(--danger-text)" }}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {detail && (
        <WebhookDetailsDrawer
          item={detail}
          rotating={rotating}
          rotateError={rotateError}
          onRotate={() => void handleRotate(detail)}
          onDelete={() => {
            setDeleteError(null);
            setDeleteTarget(detail);
          }}
          onClose={() => {
            setDetailId(null);
            setRotateError(null);
          }}
          copyStatus={copyStatus}
          onCopySample={() => void copy(SAMPLE_PAYLOAD)}
        />
      )}

      <WebhookSecretDialog
        secret={secretDialog?.secret ?? null}
        title={secretDialog?.title}
        onClose={() => {
          // Drop the secret from memory as soon as the dialog closes.
          setSecretDialog(null);
        }}
      />

      <ConfirmationModal
        isOpen={deleteTarget !== null}
        onClose={() => {
          if (deleting) return;
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => void handleDelete()}
        simpleConfirm={{
          title: "Delete webhook",
          message: `Delete the subscription for ${deleteTarget?.url ?? "this URL"}? Deliveries stop immediately.`,
          confirmLabel: "Delete",
        }}
        error={deleteError}
        isSubmitting={deleting}
      />
    </div>
  );
}

type DrawerProps = {
  item: WebhookSubscription;
  rotating: boolean;
  rotateError: string | null;
  onRotate: () => void;
  onDelete: () => void;
  onClose: () => void;
  copyStatus: "idle" | "copied" | "error";
  onCopySample: () => void;
};

function WebhookDetailsDrawer({
  item,
  rotating,
  rotateError,
  onRotate,
  onDelete,
  onClose,
  copyStatus,
  onCopySample,
}: DrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <FocusTrap
      focusTrapOptions={{
        allowOutsideClick: true,
        escapeDeactivates: false,
        fallbackFocus: () => panelRef.current ?? document.body,
      }}
    >
      <div
        className="fixed inset-0 flex justify-end bg-black/50"
        style={{ zIndex: "var(--z-index-modal)" }}
        onClick={onClose}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="webhook-details-title"
          tabIndex={-1}
          className="h-full w-full max-w-md overflow-y-auto border-l border-[var(--border)] bg-[var(--surface)] p-6 flex flex-col gap-5"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-4">
            <Text role="title" as="h2" id="webhook-details-title">
              Subscription details
            </Text>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details"
              className="rounded-full p-2 hover:bg-[var(--hover)]"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>

          <dl className="flex flex-col gap-3 text-sm">
            <div className="flex flex-col gap-1">
              <dt className="font-semibold text-[var(--muted)]">Endpoint URL</dt>
              <dd className="break-all">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline"
                  style={{ color: "var(--accent)" }}
                >
                  {item.url}
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="font-semibold text-[var(--muted)]">Events</dt>
              <dd>{item.events.map(webhookEventLabel).join(", ")}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="font-semibold text-[var(--muted)]">Created</dt>
              <dd>{item.createdAt ? new Date(item.createdAt).toLocaleString() : "Unknown"}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="font-semibold text-[var(--muted)]">Status</dt>
              <dd>{item.active ? "Active" : "Inactive"}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="font-semibold text-[var(--muted)]">Signature header</dt>
              <dd className="font-mono">{WEBHOOK_SIGNATURE_HEADER}</dd>
            </div>
          </dl>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <Text role="body" as="h3" className="font-semibold">
                Sample payload
              </Text>
              <button
                type="button"
                onClick={onCopySample}
                className="flex items-center gap-2 rounded border border-[var(--border)] px-2 py-1 text-sm"
              >
                <Copy size={14} aria-hidden="true" />
                {copyStatus === "copied" ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="max-h-56 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-xs">
              {SAMPLE_PAYLOAD}
            </pre>
            <span role="status" aria-live="polite" className="text-xs text-[var(--muted)]">
              {copyStatus === "error" ? "Could not copy the payload." : null}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={onRotate}
              disabled={rotating}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-semibold disabled:opacity-60"
            >
              {rotating ? "Rotating..." : "Rotate secret"}
            </button>
            {rotateError && (
              <p role="alert" className="text-sm" style={{ color: "var(--danger-text)" }}>
                {rotateError}
              </p>
            )}
            <button
              type="button"
              onClick={onDelete}
              className="flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
              style={{ background: "var(--danger)", color: "var(--accent-fg)" }}
            >
              <Trash2 size={16} aria-hidden="true" />
              Delete subscription
            </button>
          </div>
        </div>
      </div>
    </FocusTrap>
  );
}
