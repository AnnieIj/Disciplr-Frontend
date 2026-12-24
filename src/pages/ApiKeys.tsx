import { useCallback, useEffect, useMemo, useState } from "react";
import { KeyRound, Plus, RefreshCw, RotateCw, ShieldOff, X } from "lucide-react";
import {
  API_SCOPES,
  apiCreateApiKey,
  apiListApiKeys,
  apiRevokeApiKey,
  apiRotateApiKey,
  type ApiKeyRecord,
  type ApiScope,
} from "../services/api";
import { ApiKeySecretDialog } from "../components/ApiKeySecretDialog";
import { ConfirmationModal } from "../components/ConfirmationModal";
import { Modal } from "../components/Modal";
import { Text } from "../components/Text";

function sortByLastUsedNewestFirst(keys: ApiKeyRecord[]): ApiKeyRecord[] {
  return [...keys].sort((a, b) => {
    const aLast = a.lastUsedAt ? Date.parse(a.lastUsedAt) : Number.NEGATIVE_INFINITY;
    const bLast = b.lastUsedAt ? Date.parse(b.lastUsedAt) : Number.NEGATIVE_INFINITY;
    if (aLast !== bLast) return bLast - aLast;
    const aCreated = Date.parse(a.createdAt) || 0;
    const bCreated = Date.parse(b.createdAt) || 0;
    return bCreated - aCreated;
  });
}

function formatDate(value: string | null): string {
  if (!value) return "Never";
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return value;
  return new Date(parsed).toLocaleString();
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export default function ApiKeys() {
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Create dialog state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createLabel, setCreateLabel] = useState("");
  const [createScopes, setCreateScopes] = useState<ApiScope[]>(["analytics:read"]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Plaintext secret lives only in component state and is cleared on close.
  const [secretState, setSecretState] = useState<{
    secret: string;
    label: string;
    title: string;
  } | null>(null);

  // Rotate state
  const [rotatingId, setRotatingId] = useState<string | null>(null);
  const [rotateError, setRotateError] = useState<{ id: string; message: string } | null>(null);

  // Revoke state
  const [revokeTarget, setRevokeTarget] = useState<ApiKeyRecord | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const loadKeys = useCallback(async () => {
    setLoading(true);
    setListError(null);
    try {
      const items = await apiListApiKeys();
      setKeys(items);
    } catch (err) {
      setListError(getErrorMessage(err, "Failed to load API keys."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadKeys();
  }, [loadKeys]);

  const sortedKeys = useMemo(() => sortByLastUsedNewestFirst(keys), [keys]);

  const toggleScope = (scope: ApiScope) => {
    setCreateScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope],
    );
  };

  const openCreateDialog = () => {
    setCreateLabel("");
    setCreateScopes(["analytics:read"]);
    setCreateError(null);
    setIsCreateOpen(true);
  };

  const submitCreate = async () => {
    const trimmed = createLabel.trim();
    if (!trimmed) {
      setCreateError("Label is required.");
      return;
    }
    if (createScopes.length === 0) {
      setCreateError("Select at least one scope.");
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const result = await apiCreateApiKey({ label: trimmed, scopes: createScopes });
      setKeys((prev) => [result.apiKey, ...prev]);
      setIsCreateOpen(false);
      setSecretState({
        secret: result.secret,
        label: result.apiKey.label,
        title: "API key created",
      });
    } catch (err) {
      setCreateError(getErrorMessage(err, "Failed to create API key."));
    } finally {
      setCreating(false);
    }
  };

  const handleRotate = async (key: ApiKeyRecord) => {
    if (key.status === "revoked" || rotatingId) return;
    setRotatingId(key.id);
    setRotateError(null);
    try {
      const result = await apiRotateApiKey(key.id);
      setKeys((prev) => prev.map((item) => (item.id === key.id ? result.apiKey : item)));
      setSecretState({
        secret: result.secret,
        label: result.apiKey.label,
        title: "API key rotated",
      });
    } catch (err) {
      setRotateError({
        id: key.id,
        message: getErrorMessage(err, "Failed to rotate API key."),
      });
    } finally {
      setRotatingId(null);
    }
  };

  const confirmRevoke = async () => {
    if (!revokeTarget || revoking) return;
    setRevoking(true);
    setRevokeError(null);
    try {
      const updated = await apiRevokeApiKey(revokeTarget.id);
      setKeys((prev) => prev.map((item) => (item.id === revokeTarget.id ? updated : item)));
      setRevokeTarget(null);
    } catch (err) {
      setRevokeError(getErrorMessage(err, "Failed to revoke API key."));
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-6 flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Text role="title" as="h1" className="text-[var(--text)]">
            API Keys
          </Text>
          <p className="text-sm text-[var(--muted)] mt-1">
            Manage API keys for analytics and vault endpoints. Secrets are shown only once upon creation or rotation.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateDialog}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-sm font-medium hover:opacity-90 transition-opacity"
        >
          <Plus size={16} aria-hidden="true" />
          Create API key
        </button>
      </div>

      {listError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-red-500/40 bg-red-500/10 text-sm text-[var(--text)]"
        >
          <span>{listError}</span>
          <button
            type="button"
            onClick={() => void loadKeys()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs font-medium hover:bg-[var(--hover)]"
          >
            <RefreshCw size={14} aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {rotateError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-red-500/40 bg-red-500/10 text-sm text-[var(--text)]"
        >
          <span>{rotateError.message}</span>
          <button
            type="button"
            onClick={() => {
              const target = keys.find((k) => k.id === rotateError.id);
              if (target) void handleRotate(target);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs font-medium hover:bg-[var(--hover)]"
          >
            <RefreshCw size={14} aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[var(--muted)]">Loading API keys...</div>
        ) : sortedKeys.length === 0 ? (
          <div className="p-8 text-center flex flex-col items-center gap-3">
            <KeyRound size={28} className="text-[var(--muted)]" aria-hidden="true" />
            <p className="text-sm text-[var(--muted)]">No API keys yet. Create one to get started.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--muted)] text-xs uppercase tracking-wider">
                  <th className="py-3 px-4 font-medium">Label</th>
                  <th className="py-3 px-4 font-medium">Scopes</th>
                  <th className="py-3 px-4 font-medium">Created</th>
                  <th className="py-3 px-4 font-medium">Last used</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {sortedKeys.map((apiKey) => {
                  const isRevoked = apiKey.status === "revoked";
                  return (
                    <tr key={apiKey.id} data-testid={`api-key-row-${apiKey.id}`}>
                      <td className="py-3 px-4 font-medium text-[var(--text)]">{apiKey.label}</td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1.5">
                          {apiKey.scopes.map((scope) => (
                            <span
                              key={scope}
                              className="px-2 py-0.5 rounded-md text-xs font-mono border border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                            >
                              {scope}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[var(--muted)] whitespace-nowrap">
                        {formatDate(apiKey.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-[var(--muted)] whitespace-nowrap">
                        {formatDate(apiKey.lastUsedAt)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            isRevoked
                              ? "bg-red-500/15 text-red-500"
                              : "bg-emerald-500/15 text-emerald-500"
                          }`}
                        >
                          {isRevoked ? "Revoked" : "Active"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleRotate(apiKey)}
                            disabled={isRevoked || rotatingId === apiKey.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[var(--border)] text-xs font-medium text-[var(--text)] hover:bg-[var(--hover)] disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <RotateCw size={13} aria-hidden="true" />
                            {rotatingId === apiKey.id ? "Rotating..." : "Rotate"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRevokeError(null);
                              setRevokeTarget(apiKey);
                            }}
                            disabled={isRevoked}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-500/40 text-xs font-medium text-red-500 hover:bg-red-500/10 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <ShieldOff size={13} aria-hidden="true" />
                            Revoke
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create API Key Dialog */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => !creating && setIsCreateOpen(false)}
        ariaLabelledBy="create-api-key-title"
      >
        <div className="px-6 py-4 border-b border-[var(--border)] flex justify-between items-center bg-[var(--surface)]">
          <Text role="title" as="h2" id="create-api-key-title" className="text-[var(--text)]">
            Create API key
          </Text>
          <button
            type="button"
            onClick={() => setIsCreateOpen(false)}
            disabled={creating}
            className="p-2 text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--hover)] transition-colors rounded-full disabled:opacity-50"
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitCreate();
          }}
          className="px-6 py-6 flex flex-col gap-5"
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor="api-key-label" className="text-sm font-medium text-[var(--text)]">
              Label
            </label>
            <input
              id="api-key-label"
              type="text"
              value={createLabel}
              onChange={(e) => setCreateLabel(e.target.value)}
              placeholder="e.g. Production analytics"
              className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium text-[var(--text)] mb-1">Scopes</legend>
            {API_SCOPES.map((scope) => (
              <label
                key={scope}
                className="flex items-center gap-2.5 text-sm text-[var(--text)] cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={createScopes.includes(scope)}
                  onChange={() => toggleScope(scope)}
                  className="rounded border-[var(--border)]"
                />
                <span className="font-mono text-xs">{scope}</span>
              </label>
            ))}
          </fieldset>

          {createError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 p-3 rounded-lg border border-red-500/40 bg-red-500/10 text-xs text-[var(--text)]"
            >
              <span>{createError}</span>
              <button
                type="button"
                onClick={() => void submitCreate()}
                disabled={creating}
                className="px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--surface)] font-medium hover:bg-[var(--hover)]"
              >
                Retry
              </button>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              disabled={creating}
              className="px-4 py-2 rounded-lg border border-[var(--border)] text-sm font-medium text-[var(--text)] hover:bg-[var(--hover)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
            >
              {creating ? "Creating..." : "Create key"}
            </button>
          </div>
        </form>
      </Modal>

      {/* One-time Secret Dialog */}
      <ApiKeySecretDialog
        isOpen={Boolean(secretState)}
        secret={secretState?.secret ?? null}
        label={secretState?.label}
        title={secretState?.title}
        onClose={() => setSecretState(null)}
      />

      {/* Revoke Confirmation Modal */}
      <ConfirmationModal
        isOpen={Boolean(revokeTarget)}
        onClose={() => {
          if (!revoking) {
            setRevokeTarget(null);
            setRevokeError(null);
          }
        }}
        onConfirm={() => void confirmRevoke()}
        isSubmitting={revoking}
        error={revokeError}
        simpleConfirm={{
          title: "Revoke API key",
          message: revokeTarget
            ? `Are you sure you want to revoke "${revokeTarget.label}"? Any integrations using this key will immediately stop working.`
            : "",
          confirmLabel: revoking ? "Revoking..." : "Revoke key",
        }}
      />
    </div>
  );
}
