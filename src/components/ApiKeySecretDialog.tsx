import { useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, X } from "lucide-react";
import { Modal } from "./Modal";
import { Text } from "./Text";

export interface ApiKeySecretDialogProps {
  isOpen: boolean;
  secret: string | null;
  label?: string;
  title?: string;
  onClose: () => void;
}

/**
 * Displays a newly created or rotated API key plaintext secret exactly once.
 * The caller is responsible for clearing the secret from state on `onClose`.
 */
export function ApiKeySecretDialog({
  isOpen,
  secret,
  label,
  title = "Save your API key",
  onClose,
}: ApiKeySecretDialogProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
    }
  }, [isOpen]);

  const handleCopy = async () => {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen && Boolean(secret)}
      onClose={onClose}
      ariaLabelledBy="api-key-secret-title"
      ariaDescribedBy="api-key-secret-warning"
    >
      <div className="px-6 py-4 border-b border-[var(--border)] flex justify-between items-center bg-[var(--surface)]">
        <Text role="title" as="h2" id="api-key-secret-title" className="text-[var(--text)]">
          {title}
        </Text>
        <button
          type="button"
          onClick={onClose}
          className="p-2 text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--hover)] transition-colors rounded-full"
          aria-label="Close dialog"
        >
          <X size={20} />
        </button>
      </div>

      <div className="px-6 py-6 flex flex-col gap-4">
        {label && (
          <p className="text-sm text-[var(--muted)]">
            Key: <span className="font-medium text-[var(--text)]">{label}</span>
          </p>
        )}

        <div
          id="api-key-secret-warning"
          role="alert"
          className="flex items-start gap-3 p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-sm text-[var(--text)]"
        >
          <AlertTriangle size={18} className="shrink-0 mt-0.5 text-amber-500" aria-hidden="true" />
          <span>
            Copy this secret now. For your security, it is shown only once and cannot be retrieved again after you close this dialog.
          </span>
        </div>

        <div className="flex items-center gap-2 p-3 rounded-lg border border-[var(--border)] bg-[var(--bg)]">
          <code
            data-testid="api-key-plaintext-secret"
            className="flex-1 text-xs sm:text-sm font-mono break-all select-all text-[var(--text)]"
          >
            {secret}
          </code>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-sm font-medium text-[var(--text)] hover:bg-[var(--hover)] transition-colors shrink-0"
          >
            {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-sm font-medium hover:opacity-90 transition-opacity"
          >
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}
