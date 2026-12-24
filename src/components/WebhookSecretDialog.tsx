import { Copy, KeyRound, ShieldAlert } from "lucide-react";
import { Modal } from "./Modal";
import { Text } from "./Text";
import { useCopyToClipboard } from "../hooks/useCopyToClipboard";

export type WebhookSecretDialogProps = {
  /** The signing secret. It is only shown in this dialog and never stored. */
  secret: string | null;
  /** Optional heading so the same dialog serves create and rotate. */
  title?: string;
  onClose: () => void;
};

/**
 * Shows a signing secret exactly once with a copy button. The caller must drop
 * the secret when the dialog closes, so it cannot be read again later.
 */
export function WebhookSecretDialog({ secret, title, onClose }: WebhookSecretDialogProps) {
  const { status, copy } = useCopyToClipboard();

  return (
    <Modal
      isOpen={secret !== null}
      onClose={onClose}
      ariaLabelledBy="webhook-secret-title"
      contentClassName="rounded-xl max-w-lg w-full overflow-hidden flex flex-col bg-[var(--surface)] border border-[var(--border)]"
    >
      <div className="px-6 py-4 border-b border-[var(--border)] flex items-center gap-2">
        <KeyRound size={20} className="text-[var(--accent)]" aria-hidden="true" />
        <Text role="title" as="h2" id="webhook-secret-title">
          {title ?? "Signing secret"}
        </Text>
      </div>
      <div className="px-6 py-6 flex flex-col gap-4">
        <div
          className="flex gap-3 rounded-lg border p-4 text-sm"
          style={{
            borderColor: "var(--warning)",
            background: "var(--warning-transparent)",
            color: "var(--warning-text)",
          }}
        >
          <ShieldAlert size={20} className="flex-shrink-0" aria-hidden="true" />
          <p>
            Copy this secret now. It is shown once and cannot be viewed again. If you lose it,
            rotate the secret to get a new one.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="webhook-secret-value" className="text-sm font-semibold text-[var(--muted)]">
            Secret
          </label>
          <div className="flex items-center gap-2">
            <input
              id="webhook-secret-value"
              type="text"
              readOnly
              value={secret ?? ""}
              className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 font-mono text-sm text-[var(--text)]"
            />
            <button
              type="button"
              onClick={() => void copy(secret ?? "")}
              className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium text-[var(--text)] hover:bg-[var(--hover)]"
            >
              <Copy size={16} aria-hidden="true" />
              {status === "copied" ? "Copied" : "Copy"}
            </button>
          </div>
          <span role="status" aria-live="polite" className="text-xs text-[var(--muted)]">
            {status === "error" ? "Could not copy. Select the secret and copy it by hand." : null}
          </span>
        </div>
      </div>
      <div className="px-6 py-4 border-t border-[var(--border)] flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg px-5 py-2 text-sm font-bold"
          style={{ background: "var(--accent)", color: "var(--accent-fg)" }}
        >
          Done
        </button>
      </div>
    </Modal>
  );
}
