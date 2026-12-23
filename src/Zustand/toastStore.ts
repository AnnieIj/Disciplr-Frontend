import { create } from "zustand";
import { BoundaryError } from "./boundaryErrors";
import { getSession, subscribeSession } from "./sessionBoundary";
import { validate } from "./validateMiddleware";

export const TOAST_DEFAULT_DURATION_MS = 4000;
export const TOAST_REDUCED_MOTION_DURATION_MS = 1500;
export const TOAST_MAX_VISIBLE = 5;
export const TOAST_MAX_MESSAGE_LENGTH = 280;

export type ToastVariant = "info" | "success" | "error";

export type ToastAction = {
  label: string;
  onAction: () => void;
};

export type Toast = {
  id: string;
  message: string;
  variant: ToastVariant;
  createdAt: number;
  sessionEpoch: number;
  /** Optional keyboard-reachable action (e.g. Undo) rendered in the viewport. */
  action?: ToastAction;
  /** Called when hover/focus pauses this toast's countdown. */
  onPause?: () => void;
  /** Called when the pause ends and the countdown resumes. */
  onResume?: () => void;
};

export type ToastInput = {
  message: string;
  variant?: ToastVariant;
  durationMs?: number;
  idempotencyKey?: string;
  action?: ToastAction;
  onPause?: () => void;
  onResume?: () => void;
};

type ToastStore = {
  toasts: Toast[];
  seenKeys: string[];
  push: (input: ToastInput) => string;
  dismiss: (id: string) => void;
  /** Pause auto-expiry (hover/focus) and notify the toast's onPause. */
  pause: (id: string) => void;
  /** Resume auto-expiry with the remaining time and notify onResume. */
  resume: (id: string) => void;
  /** Replace a live toast's message (e.g. an undo countdown). */
  update: (id: string, message: string) => void;
  clear: () => void;
  dropStaleSession: (epoch: number) => void;
};

const VARIANTS = new Set<ToastVariant>(["info", "success", "error"]);

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)
  );
}

function defaultDuration(): number {
  return prefersReducedMotion()
    ? TOAST_REDUCED_MOTION_DURATION_MS
    : TOAST_DEFAULT_DURATION_MS;
}

let _idCounter = 0;
function nextId(): string {
  _idCounter += 1;
  return `toast-${Date.now().toString(36)}-${_idCounter}`;
}

export function sanitizeToastMessage(value: unknown): string {
  if (typeof value !== "string") {
    throw new BoundaryError("TAMPERED_INPUT", "Toast message must be a string.");
  }
  const trimmed = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim();
  if (trimmed.length === 0) {
    throw new BoundaryError("TAMPERED_INPUT", "Toast message must not be empty.");
  }
  if (trimmed.length > TOAST_MAX_MESSAGE_LENGTH) {
    throw new BoundaryError(
      "TAMPERED_INPUT",
      `Toast message exceeds ${TOAST_MAX_MESSAGE_LENGTH} characters.`,
    );
  }
  return trimmed;
}

export function sanitizeToastVariant(value: unknown): ToastVariant {
  if (value === undefined) return "info";
  if (typeof value !== "string" || !VARIANTS.has(value as ToastVariant)) {
    throw new BoundaryError("TAMPERED_INPUT", "Toast variant is not allowed.");
  }
  return value as ToastVariant;
}

export function sanitizeDurationMs(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new BoundaryError("TAMPERED_INPUT", "Toast duration must be a finite number.");
  }
  return value;
}

export const useToastStore = create<ToastStore>()(
  validate(
    (set, get) => {
      type TimerState = {
        handle: ReturnType<typeof setTimeout> | null;
        deadline: number;
        remainingMs: number;
        paused: boolean;
      };
      const timers: Record<string, TimerState> = {};

      function clearTimer(id: string) {
        const t = timers[id];
        if (t !== undefined) {
          if (t.handle !== null) clearTimeout(t.handle);
          delete timers[id];
        }
      }

      function armTimer(id: string, durationMs: number) {
        const handle = setTimeout(() => {
          delete timers[id];
          get().dismiss(id);
        }, durationMs);
        timers[id] = {
          handle,
          deadline: Date.now() + durationMs,
          remainingMs: durationMs,
          paused: false,
        };
      }

      function push(input: ToastInput): string {
        const message = sanitizeToastMessage(input?.message);
        const variant = sanitizeToastVariant(input?.variant);
        const durationMs = sanitizeDurationMs(input?.durationMs);
        const session = getSession();

        if (input.idempotencyKey) {
          const key = `${session.epoch}:${input.idempotencyKey}`;
          if (get().seenKeys.includes(key)) {
            throw new BoundaryError(
              "REPLAY",
              "Toast idempotency key was already used in this session.",
            );
          }
          set({ seenKeys: [...get().seenKeys, key] });
        }

        const id = nextId();
        const toast: Toast = {
          id,
          message,
          variant,
          createdAt: Date.now(),
          sessionEpoch: session.epoch,
          action:
            input.action && typeof input.action.onAction === "function"
              ? { label: sanitizeToastMessage(input.action.label), onAction: input.action.onAction }
              : undefined,
          onPause: typeof input.onPause === "function" ? input.onPause : undefined,
          onResume: typeof input.onResume === "function" ? input.onResume : undefined,
        };

        set((state) => {
          const live = state.toasts.filter((t) => t.sessionEpoch === session.epoch);
          const merged = [...live, toast];
          const cap = TOAST_MAX_VISIBLE;
          if (merged.length > cap) {
            const evicted = merged.slice(0, merged.length - cap);
            for (const t of evicted) clearTimer(t.id);
            return { toasts: merged.slice(-cap) };
          }
          return { toasts: merged };
        });

        const duration = durationMs ?? defaultDuration();
        if (duration > 0) armTimer(id, duration);

        return id;
      }

      function dismiss(id: string) {
        if (typeof id !== "string" || id.length === 0) {
          throw new BoundaryError("TAMPERED_INPUT", "Toast id is required.");
        }
        clearTimer(id);
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
      }

      function pause(id: string) {
        const t = timers[id];
        if (!t || t.paused) return;
        if (t.handle !== null) clearTimeout(t.handle);
        t.handle = null;
        t.remainingMs = Math.max(0, t.deadline - Date.now());
        t.paused = true;
        get().toasts.find((toast) => toast.id === id)?.onPause?.();
      }

      function resume(id: string) {
        const t = timers[id];
        if (!t || !t.paused) return;
        const remaining = t.remainingMs;
        armTimer(id, remaining);
        get().toasts.find((toast) => toast.id === id)?.onResume?.();
      }

      function update(id: string, message: string) {
        const next = sanitizeToastMessage(message);
        set((state) => ({
          toasts: state.toasts.map((toast) =>
            toast.id === id ? { ...toast, message: next } : toast,
          ),
        }));
      }

      function clear() {
        for (const id of Object.keys(timers)) clearTimer(id);
        set({ toasts: [] });
      }

      function dropStaleSession(epoch: number) {
        for (const toast of get().toasts) {
          if (toast.sessionEpoch !== epoch) clearTimer(toast.id);
        }
        set((state) => ({
          toasts: state.toasts.filter((t) => t.sessionEpoch === epoch),
          seenKeys: state.seenKeys.filter((k) => k.startsWith(`${epoch}:`)),
        }));
      }

      return {
        toasts: [],
        seenKeys: [],
        push,
        dismiss,
        pause,
        resume,
        update,
        clear,
        dropStaleSession,
      };
    },
    {
      name: "toast",
      validate: ({ next }) => next,
    },
  ),
);

subscribeSession((session) => {
  useToastStore.getState().dropStaleSession(session.epoch);
});

export function __resetToastStoreForTests() {
  useToastStore.getState().clear();
  useToastStore.setState({ seenKeys: [] });
}
