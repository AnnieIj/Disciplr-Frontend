import { useRef, type ReactNode } from "react";
import { useToastStore } from "../Zustand/toastStore";
import "./ToastViewport.css";

/**
 * ToastViewport — renders the queued toasts at the configured toast
 * z-index token (`var(--z-index-toast)`), with `aria-live="polite"` so
 * screen-reader users are notified of new entries. The viewport is a
 * thin shell over `useToastStore`; the store handles auto-expiry and
 * FIFO eviction.
 *
 * Success / error / info variants map to the semantic color tokens
 * (`--success`, `--danger`, `--info`) via CSS classes. Enter animation
 * is skipped when `prefers-reduced-motion: reduce` is set.
 */
export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);
  const pause = useToastStore((s) => s.pause);
  const resume = useToastStore((s) => s.resume);
  // Hover and focus pause independently; resume only when both have ended.
  const hovered = useRef(new Set<string>());
  const focused = useRef(new Set<string>());
  const maybeResume = (id: string) => {
    if (!hovered.current.has(id) && !focused.current.has(id)) resume(id);
  };

  return (
    <div
      className="toast-viewport"
      role="region"
      aria-label="Notifications"
      data-testid="toast-viewport"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          aria-live="polite"
          className={`toast toast--${t.variant}`}
          data-testid="toast"
          data-variant={t.variant}
          onMouseEnter={() => { hovered.current.add(t.id); pause(t.id); }}
          onMouseLeave={() => { hovered.current.delete(t.id); maybeResume(t.id); }}
          onFocus={() => { focused.current.add(t.id); pause(t.id); }}
          onBlur={() => { focused.current.delete(t.id); maybeResume(t.id); }}
        >
          <span className="toast__message">{t.message}</span>
          {t.action ? (
            <button
              type="button"
              className="toast__action"
              onClick={() => {
                t.action?.onAction();
                dismiss(t.id);
              }}
            >
              {t.action.label}
            </button>
          ) : null}
          <button
            type="button"
            className="toast__dismiss"
            aria-label="Dismiss notification"
            onClick={() => dismiss(t.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

/**
 * Optional provider that mounts the viewport. Layout mounts
 * `<ToastViewport />` directly; this wrapper exists for call sites that
 * prefer a provider-shaped API (e.g. storybook / isolated tests).
 */
export function ToastProvider({ children }: { children?: ReactNode }) {
  return (
    <>
      {children}
      <ToastViewport />
    </>
  );
}

