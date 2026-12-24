import { create } from "zustand";
import type { Notification } from "@/components/Notification/exampleNotification/example";
import { initialPending, initialHistory } from "../fixtures/validations";
import {
  isApiEnabled,
  apiSubmitBulkVerifications,
  type BulkVerificationItem,
  MAX_BATCH_SIZE,
  type SubmitValidationInput,
  type ValidationDecision,
} from "../services/api";
import {
  getMilestoneApprovalStatus,
  invalidateValidationHistoryCache,
  listPendingValidations,
  listValidationHistory,
  submitMilestoneApproval,
  submitValidation,
} from "../services/vaultService";
import { chunk } from "../utils/chunk";
import { MAX_BATCH_NOTES_LENGTH } from "../utils/batchNotes";
import { createSingleFlightRunner, type SingleFlightRunner } from "../utils/singleFlight";
import { logger } from "../utils/logger";
import { useToastStore } from "./toastStore";
import { getSession, subscribeSession } from "./sessionBoundary";
import { createReferenceId } from "../utils/referenceId";

// --- Existing Notification Store ---
export type NotificationItem = Notification;

type notificationsType = {
  notification: NotificationItem[];
  nextCursor: string | null;
  isLoadingMore: boolean;
  loadMore: (() => Promise<void>) | null;
  setNotification: (value: NotificationItem[]) => void;
  setPagination: (nextCursor: string | null, loadMore: (() => Promise<void>) | null) => void;
  setIsLoadingMore: (loading: boolean) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  dismiss: (id: string) => void;
  clearAll: () => void;
};

/**
 * Runtime guard for store entries. Types claim every entry is a
 * `NotificationItem`, but callers can write arbitrary payloads through
 * `setNotification`/`setState`, so every read path validates before touching
 * entry fields. Non-objects are preserved (never crashed on, never silently
 * dropped by a transition) and simply never match an id.
 */
const isRecord = (value: unknown): value is NotificationItem =>
  typeof value === "object" && value !== null;

const isList = (value: unknown): value is NotificationItem[] =>
  Array.isArray(value);

export const useNotification = create<notificationsType>((set) => ({
  notification: [],
  nextCursor: null,
  isLoadingMore: false,
  loadMore: null,
  setNotification: (value: NotificationItem[]) =>
    set((state) => {
      // Validation boundary: only arrays are accepted, and non-object entries
      // are discarded so a hostile payload cannot poison later transitions
      // (markRead/markAllRead/dismiss) or unread counting.
      if (!Array.isArray(value)) return state;
      return { notification: value.filter(isRecord) };
    }),
  setPagination: (nextCursor, loadMore) =>
    set(() => ({ nextCursor, loadMore })),
  setIsLoadingMore: (isLoadingMore) =>
    set(() => ({ isLoadingMore })),
  markRead: (id: string) =>
    set((state) => {
      if (!isList(state.notification)) return state;
      const idx = state.notification.findIndex(
        (item) => isRecord(item) && item.id === id,
      );
      if (idx === -1) return state;
      const item = state.notification[idx];
      if (item.isRead) return state;
      const notification = [...state.notification];
      notification[idx] = { ...item, isRead: true };
      return { notification };
    }),
  markAllRead: () =>
    set((state) => {
      if (!isList(state.notification)) return state;
      return {
        notification: state.notification.map((item) =>
          isRecord(item) && !item.isRead ? { ...item, isRead: true } : item,
        ),
      };
    }),
  dismiss: (id: string) =>
    set((state) => {
      if (!isList(state.notification)) return state;
      return {
        notification: state.notification.filter(
          (item) => !(isRecord(item) && item.id === id),
        ),
      };
    }),
  clearAll: () =>
    set(() => ({
      notification: [],
    })),
}));

export const useUnreadCount = () =>
  useNotification((state) =>
    isList(state.notification)
      ? state.notification.filter(
          (item) => isRecord(item) && !item.isRead,
        ).length
      : 0,
  );


// --- New Verifier Store ---
export type ValidationTask = {
  id: string;
  vaultName: string;
  owner: string;
  amount: string;
  deadline: string;
  status: 'pending' | 'approved' | 'rejected';
  milestone: string;
  evidenceUrl?: string;
  notes?: string;
  criteria?: string[];
  decidedAt?: string;
  vaultId?: string;
  milestoneId?: string;
  assignedVerifier?: string;
  txHash?: string;
};

export type ValidationDecisionOutcome = {
  id: string;
  ok: boolean;
  error?: string;
  /** True when the decision was undone or cancelled before submission. */
  cancelled?: boolean;
  info?: string;
};

/**
 * Undo window before a verifier decision is submitted (#1809). Tests and
 * e2e runs can set it to 0 (via `__setDecisionUndoMsForTests` or the
 * `VITE_DECISION_UNDO_MS` env flag) to restore immediate submission.
 */
export const DECISION_UNDO_MS = 5000;

let decisionUndoMsOverride: number | null = null;

export function getDecisionUndoMs(): number {
  if (decisionUndoMsOverride !== null) return decisionUndoMsOverride;
  const raw = import.meta.env?.VITE_DECISION_UNDO_MS as string | undefined;
  const parsed = raw === undefined ? NaN : Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DECISION_UNDO_MS;
}

/** Test-only override; pass null to restore the default/env value. */
export function __setDecisionUndoMsForTests(ms: number | null) {
  decisionUndoMsOverride = ms;
}

/** A decision applied optimistically but not yet submitted. */
export type PendingDecision = {
  id: string;
  taskIds: string[];
  decision: ValidationDecision;
  notes?: string;
  /** Epoch ms when submission is due (moves while paused). */
  submitAt: number;
  paused: boolean;
};

export type QueueStatus = 'idle' | 'loading' | 'ready' | 'error';

const ALREADY_APPROVED_MESSAGE = 'You have already approved this milestone.';

type SubmissionResult = { alreadyApproved?: boolean };

type QueueLoadOptions = { force?: boolean };

const QUEUE_LOAD_ERROR_MESSAGE =
  'Unable to load the verifier queue. Please try again.';

export type HistoryStatus = 'idle' | 'loading' | 'ready' | 'error';

type VerifierStoreType = {
  pendingValidations: ValidationTask[];
  validationHistory: ValidationTask[];
  /** Decisions inside their undo window, keyed by decision id. */
  pendingDecisions: Record<string, PendingDecision>;
  /** Bulk submission progress: null when idle, {done, total} during a chunked run. */
  bulkProgress: { done: number; total: number } | null;
  approveValidation: (id: string, notes?: string) => void | Promise<void | string>;
  rejectValidation: (id: string, notes?: string) => void | Promise<void | string>;
  batchApprove: (ids: string[], notes?: string) => Promise<ValidationDecisionOutcome[]>;
  batchReject: (ids: string[], notes?: string) => Promise<ValidationDecisionOutcome[]>;
  scheduleDecision: (
    ids: string[],
    decision: ValidationDecision,
    notes?: string,
  ) => Promise<ValidationDecisionOutcome[]>;
  undoDecision: (decisionId: string) => void;
  flushDecisions: () => Promise<void>;
  pauseDecision: (decisionId: string) => void;
  resumeDecision: (decisionId: string) => void;
  queueStatus: QueueStatus;
  queueError: string | null;
  historyStatus: HistoryStatus;
  historyError: string | null;
  loadQueue: (options?: QueueLoadOptions) => Promise<void>;
  loadHistory: (options?: QueueLoadOptions) => Promise<void>;
};

export function getInitialVerifierQueueState(): Pick<
  VerifierStoreType,
  'pendingValidations' | 'queueStatus' | 'queueError'
> {
  if (isApiEnabled()) {
    return {
      pendingValidations: [],
      queueStatus: 'idle',
      queueError: null,
    };
  }
  return {
    pendingValidations: initialPending,
    queueStatus: 'ready',
    queueError: null,
  };
}

// Mock initial data lives in src/fixtures/validations.ts (imported at top).

const submissionRunners = new Map<string, SingleFlightRunner<[SubmitValidationInput], SubmissionResult>>();

async function submitDecisionInput(input: SubmitValidationInput): Promise<SubmissionResult> {
  if (input.decision === 'approve') {
    let threshold = 1;
    try {
      const status = await getMilestoneApprovalStatus(input.vaultId, input.milestoneId);
      threshold = status.approvalThreshold;
    } catch {
      // Fall back to the existing single-verifier validate path.
      threshold = 1;
    }
    if (threshold > 1) {
      const result = await submitMilestoneApproval({
        vaultId: input.vaultId,
        milestoneId: input.milestoneId,
        verifier: input.verifier,
      });
      return { alreadyApproved: result.alreadyApproved };
    }
  }
  await submitValidation(input);
  return {};
}

function getSubmissionRunner(taskId: string): SingleFlightRunner<[SubmitValidationInput], SubmissionResult> {
  let runner = submissionRunners.get(taskId);
  if (!runner) {
    runner = createSingleFlightRunner((input: SubmitValidationInput) => submitDecisionInput(input));
    submissionRunners.set(taskId, runner);
  }
  return runner;
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message.trim() ? error.message : 'Unknown validation error.';
}

function applyDecision(
  state: VerifierStoreType,
  ids: string[],
  decision: ValidationDecision,
  notes?: string,
) {
  const targets = new Set([...new Set(ids)]);
  if (targets.size === 0) return state;

  const decidedAt = new Date().toISOString();
  const moved = state.pendingValidations
    .filter((task) => targets.has(task.id))
    .map((task) => ({
      ...task,
      status: decision === 'approve' ? ('approved' as const) : ('rejected' as const),
      notes,
      decidedAt,
    }));

  if (moved.length === 0) return state;

  return {
    pendingValidations: state.pendingValidations.filter((task) => !targets.has(task.id)),
    validationHistory: [...moved.reverse(), ...state.validationHistory],
  };
}

function mergeHistory(
  server: ValidationTask[],
  local: ValidationTask[],
): ValidationTask[] {
  const remoteById = new Map(server.map((task) => [task.id, task]));
  const seen = new Set<string>();
  const merged: ValidationTask[] = [];

  for (const task of local) {
    if (seen.has(task.id)) continue;
    seen.add(task.id);
    const remote = remoteById.get(task.id);
    merged.push(
      remote
        ? {
            ...remote,
            ...task,
            notes: task.notes ?? remote.notes,
            txHash: task.txHash ?? remote.txHash,
            decidedAt: remote.decidedAt ?? task.decidedAt,
          }
        : task,
    );
  }

  for (const task of server) {
    if (seen.has(task.id)) continue;
    seen.add(task.id);
    merged.push(task);
  }

  return merged;
}

function rollbackDecision(
  snapshot: Pick<VerifierStoreType, 'pendingValidations' | 'validationHistory'>,
  failedIds: Set<string>,
) {
  return (state: VerifierStoreType) => {
    const currentIds = new Set(state.pendingValidations.map((task) => task.id));
    const snapshotIds = new Set(snapshot.pendingValidations.map((task) => task.id));
    const pendingValidations = snapshot.pendingValidations
      .filter((task) => failedIds.has(task.id) || currentIds.has(task.id))
      .map((task) =>
        failedIds.has(task.id)
          ? { ...task, status: 'pending' as const, notes: undefined, decidedAt: undefined }
          : task,
      );

    state.pendingValidations.forEach((task) => {
      if (!snapshotIds.has(task.id)) pendingValidations.push(task);
    });

    return {
      pendingValidations,
      validationHistory: state.validationHistory.filter((task) => !failedIds.has(task.id)),
    };
  };
}

type PendingEntry = {
  id: string;
  tasks: ValidationTask[];
  decision: ValidationDecision;
  notes?: string;
  snapshot: Pick<VerifierStoreType, 'pendingValidations' | 'validationHistory'>;
  sessionEpoch: number;
  /** Per-task idempotency keys (task.id → UUID). */
  idempotencyKeys: Map<string, string>;
  apiEnabled: boolean;
  deadline: number;
  remainingMs: number;
  paused: boolean;
  settled: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  countdown: ReturnType<typeof setInterval> | null;
  toastId: string | null;
  lastToastSeconds: number;
  resolve: (outcomes: ValidationDecisionOutcome[]) => void;
};

let decisionCounter = 0;

export const useVerifierStore = create<VerifierStoreType>((set, get) => {
  const entries = new Map<string, PendingEntry>();

  const toastMessage = (entry: PendingEntry, seconds: number) => {
    const verb = entry.decision === 'approve' ? 'Approved' : 'Rejected';
    const noun = entry.tasks.length === 1 ? 'milestone' : 'milestones';
    return `${verb} ${entry.tasks.length} ${noun} - submitting in ${seconds}s`;
  };

  const clearEntryTimers = (entry: PendingEntry) => {
    if (entry.timer !== null) clearTimeout(entry.timer);
    if (entry.countdown !== null) clearInterval(entry.countdown);
    entry.timer = null;
    entry.countdown = null;
  };

  const removePending = (entry: PendingEntry) => {
    entries.delete(entry.id);
    set((state) => {
      if (!(entry.id in state.pendingDecisions)) return state;
      const pendingDecisions = { ...state.pendingDecisions };
      delete pendingDecisions[entry.id];
      return { pendingDecisions };
    });
    if (entry.toastId) useToastStore.getState().dismiss(entry.toastId);
  };

  const submitEntry = async (entry: PendingEntry): Promise<void> => {
    if (entry.settled) return;
    entry.settled = true;
    clearEntryTimers(entry);
    removePending(entry);

    if (!entry.apiEnabled) {
      // Offline fixture mode: the optimistic decision is the final state.
      entry.resolve(entry.tasks.map((task) => ({ id: task.id, ok: true })));
      return;
    }

    // Single-item decisions keep the existing per-item endpoint so their
    // behaviour (single-flight dedup, threshold routing, alreadyApproved) is
    // unchanged.  Multi-item batches go through the bulk endpoint, chunked at
    // MAX_BATCH_SIZE and submitted sequentially.
    const outcomes = await (entry.tasks.length === 1
      ? submitSingle(entry)
      : submitBulk(entry));

    const failedIds = new Set(
      outcomes.filter((outcome) => !outcome.ok).map((outcome) => outcome.id),
    );
    if (failedIds.size > 0) {
      set(rollbackDecision(entry.snapshot, failedIds));
      useToastStore.getState().push({
        message: `Could not submit ${failedIds.size} decision${failedIds.size === 1 ? '' : 's'} - returned to the queue.`,
        variant: 'error',
      });
    } else if (outcomes.length > 0) {
      // A successful submission changes server-side history: invalidate the
      // cached page so the next history load refetches.
      invalidateValidationHistoryCache(getSession().address ?? undefined);
    }
    entry.resolve(outcomes);
  };

  /** Per-item path for single decisions (preserves single-flight and threshold routing). */
  async function submitSingle(entry: PendingEntry): Promise<ValidationDecisionOutcome[]> {
    const task = entry.tasks[0];
    try {
      const result = await getSubmissionRunner(task.id).run({
        id: task.id,
        vaultId: task.vaultId ?? task.id,
        milestoneId: task.milestoneId ?? task.id,
        decision: entry.decision,
        notes: entry.notes,
        verifier: task.assignedVerifier,
        idempotencyKey: entry.idempotencyKeys.get(task.id),
      });
      return [
        {
          id: task.id,
          ok: true,
          ...(result?.alreadyApproved ? { info: ALREADY_APPROVED_MESSAGE } : {}),
        },
      ];
    } catch (error) {
      return [{ id: task.id, ok: false, error: errorMessage(error) }];
    }
  }

  /** Bulk path for ≥ 2 tasks: chunks, submits sequentially, maps per-item results. */
  async function submitBulk(entry: PendingEntry): Promise<ValidationDecisionOutcome[]> {
    // Trim notes to the max length before sending.
    const trimmedNotes =
      entry.notes && entry.notes.length > MAX_BATCH_NOTES_LENGTH
        ? entry.notes.slice(0, MAX_BATCH_NOTES_LENGTH)
        : entry.notes;

    const chunks = chunk(entry.tasks, MAX_BATCH_SIZE);
    const totalChunks = chunks.length;
    set({ bulkProgress: { done: 0, total: totalChunks } });

    const allOutcomes: ValidationDecisionOutcome[] = [];

    for (let i = 0; i < chunks.length; i++) {
      const chunkTasks = chunks[i];
      const items: BulkVerificationItem[] = chunkTasks.map((task) => ({
        vaultId: task.vaultId ?? task.id,
        milestoneId: task.milestoneId ?? task.id,
        decision: entry.decision,
        ...(trimmedNotes ? { notes: trimmedNotes } : {}),
        ...(task.assignedVerifier ? { verifier: task.assignedVerifier } : {}),
      }));

      let chunkResults: ValidationDecisionOutcome[];
      try {
        const bulkResults = await apiSubmitBulkVerifications(items);

        // Map bulk response back to task-id-keyed outcomes.
        // Items missing from the response are treated as failures.
        const byMilestoneId = new Map(
          bulkResults.map((r) => [r.milestoneId, r]),
        );
        chunkResults = chunkTasks.map((task) => {
          const milestoneId = task.milestoneId ?? task.id;
          const r = byMilestoneId.get(milestoneId);
          if (!r) {
            // Log only counts — never task IDs.
            logger.warn('[submitBulk] No result for milestone in bulk response', {
              chunkIndex: i,
              totalItems: chunkTasks.length,
            });
            return { id: task.id, ok: false, error: 'No result returned for this item.' };
          }
          return { id: task.id, ok: r.ok, ...(r.error ? { error: r.error } : {}) };
        });
      } catch (error) {
        // Network / API error for this whole chunk: mark every item failed.
        logger.warn('[submitBulk] Chunk failed', {
          chunkIndex: i,
          totalChunks,
          status: error instanceof Error ? error.message : 'unknown',
        });
        const errMsg = errorMessage(error);
        chunkResults = chunkTasks.map((task) => ({
          id: task.id,
          ok: false,
          error: errMsg,
        }));
      }

      allOutcomes.push(...chunkResults);
      set({ bulkProgress: { done: i + 1, total: totalChunks } });
    }

    set({ bulkProgress: null });
    return allOutcomes;
  }

  const cancelEntry = (entry: PendingEntry, reason: string) => {
    if (entry.settled) return;
    entry.settled = true;
    clearEntryTimers(entry);
    removePending(entry);
    set(rollbackDecision(entry.snapshot, new Set(entry.tasks.map((task) => task.id))));
    entry.resolve(
      entry.tasks.map((task) => ({ id: task.id, ok: false, error: reason, cancelled: true })),
    );
    invalidateValidationHistoryCache(getSession().address ?? undefined);
  };

  const armEntry = (entry: PendingEntry) => {
    entry.deadline = Date.now() + entry.remainingMs;
    entry.timer = setTimeout(() => {
      void submitEntry(entry);
    }, entry.remainingMs);
    entry.countdown = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((entry.deadline - Date.now()) / 1000));
      if (seconds !== entry.lastToastSeconds && entry.toastId) {
        entry.lastToastSeconds = seconds;
        useToastStore.getState().update(entry.toastId, toastMessage(entry, seconds));
      }
    }, 250);
    set((state) => ({
      pendingDecisions: {
        ...state.pendingDecisions,
        [entry.id]: {
          id: entry.id,
          taskIds: entry.tasks.map((task) => task.id),
          decision: entry.decision,
          notes: entry.notes,
          submitAt: entry.deadline,
          paused: entry.paused,
        },
      },
    }));
  };

  const scheduleDecision = (
    ids: string[],
    decision: ValidationDecision,
    notes?: string,
  ): Promise<ValidationDecisionOutcome[]> => {
    const state = get();
    const decidedIds = new Set(state.validationHistory.map((task) => task.id));
    const wanted = new Set(ids);
    const targets = state.pendingValidations.filter(
      (task) => wanted.has(task.id) && !decidedIds.has(task.id),
    );
    if (targets.length === 0) return Promise.resolve([]);

    const snapshot = {
      pendingValidations: state.pendingValidations,
      validationHistory: state.validationHistory,
    };
    set((current) => applyDecision(current, targets.map((task) => task.id), decision, notes));

    decisionCounter += 1;
    const delayMs = getDecisionUndoMs();
    let resolve!: (outcomes: ValidationDecisionOutcome[]) => void;
    const promise = new Promise<ValidationDecisionOutcome[]>((res) => {
      resolve = res;
    });
    const entry: PendingEntry = {
      id: `decision-${Date.now().toString(36)}-${decisionCounter}`,
      tasks: targets,
      decision,
      notes,
      snapshot,
      sessionEpoch: getSession().epoch,
      apiEnabled: isApiEnabled(),
      deadline: Date.now() + delayMs,
      remainingMs: delayMs,
      paused: false,
      settled: false,
      timer: null,
      countdown: null,
      toastId: null,
      lastToastSeconds: Math.ceil(delayMs / 1000),
      idempotencyKeys: new Map(targets.map((task) => [task.id, createReferenceId()])),
      resolve,
    };

    if (delayMs <= 0) {
      void submitEntry(entry);
      return promise;
    }

    entries.set(entry.id, entry);
    entry.toastId = useToastStore.getState().push({
      message: toastMessage(entry, entry.lastToastSeconds),
      variant: 'success',
      durationMs: delayMs,
      action: { label: 'Undo', onAction: () => cancelEntry(entry, 'Undone') },
      onPause: () => get().pauseDecision(entry.id),
      onResume: () => get().resumeDecision(entry.id),
    });
    armEntry(entry);
    return promise;
  };

  const single = (id: string, decision: ValidationDecision, notes?: string) =>
    scheduleDecision([id], decision, notes).then((outcomes) => {
      const failed = outcomes.find((outcome) => !outcome.ok && !outcome.cancelled);
      if (failed) {
        throw new Error(
          failed.error ?? `Unable to ${decision === 'approve' ? 'approve' : 'reject'} ${id}.`,
        );
      }
      return outcomes.find((outcome) => outcome.info)?.info;
    });

  // A wallet switch must never submit a decision made under the old wallet:
  // cancel (roll back) anything still inside its undo window.
  subscribeSession((session) => {
    for (const entry of [...entries.values()]) {
      if (entry.sessionEpoch !== session.epoch) {
        cancelEntry(entry, 'Cancelled: wallet changed');
      }
    }
  });

  // Closing or leaving the tab flushes pending decisions immediately so an
  // optimistic decision is never silently lost.
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => {
      void get().flushDecisions();
    });
  }

  return {
    ...getInitialVerifierQueueState(),
    pendingDecisions: {},
    bulkProgress: null,
    // In API mode the fixture history must never render, not even before the
    // first load resolves. Offline fixture mode keeps it.
    validationHistory: isApiEnabled() ? [] : initialHistory,
    historyStatus: isApiEnabled() ? 'idle' : 'ready',
    historyError: null,

    approveValidation: (id, notes) => single(id, 'approve', notes),
    rejectValidation: (id, notes) => single(id, 'reject', notes),
    batchApprove: (ids, notes) => scheduleDecision(ids, 'approve', notes),
    batchReject: (ids, notes) => scheduleDecision(ids, 'reject', notes),
    scheduleDecision,

    undoDecision: (decisionId) => {
      const entry = entries.get(decisionId);
      if (entry) cancelEntry(entry, 'Undone');
    },

    flushDecisions: async () => {
      await Promise.all([...entries.values()].map((entry) => submitEntry(entry)));
    },

    pauseDecision: (decisionId) => {
      const entry = entries.get(decisionId);
      if (!entry || entry.settled || entry.paused) return;
      entry.paused = true;
      entry.remainingMs = Math.max(0, entry.deadline - Date.now());
      clearEntryTimers(entry);
      set((state) => {
        const pending = state.pendingDecisions[decisionId];
        if (!pending) return state;
        return {
          pendingDecisions: {
            ...state.pendingDecisions,
            [decisionId]: { ...pending, paused: true, submitAt: Date.now() + entry.remainingMs },
          },
        };
      });
    },

    resumeDecision: (decisionId) => {
      const entry = entries.get(decisionId);
      if (!entry || entry.settled || !entry.paused) return;
      entry.paused = false;
      armEntry(entry);
    },

    loadQueue: async (options) => {
      if (!isApiEnabled()) {
        if (get().queueStatus !== 'ready' || get().queueError !== null) {
          set({ queueStatus: 'ready', queueError: null });
        }
        return;
      }
      set((state) => ({
        pendingValidations:
          state.queueStatus === 'idle' || state.pendingValidations === initialPending
            ? []
            : state.pendingValidations,
        queueStatus: 'loading',
        queueError: null,
      }));
      try {
        const tasks = await listPendingValidations(options);
        set({ pendingValidations: tasks, queueStatus: 'ready', queueError: null });
      } catch (error) {
        logger.warn('[useVerifierStore] Unable to load verifier queue from API.', {
          error: errorMessage(error),
        });
        set({ queueStatus: 'error', queueError: QUEUE_LOAD_ERROR_MESSAGE });
      }
    },

    loadHistory: async (options) => {
      if (!isApiEnabled()) return;
      const session = getSession();
      const address = session.address;
      const epoch = session.epoch;

      if (!address) {
        set({ validationHistory: [], historyStatus: 'ready', historyError: null });
        return;
      }

      set({ historyStatus: 'loading', historyError: null });
      try {
        const server = await listValidationHistory(address, options);
        const latest = getSession();
        if (latest.address !== address || latest.epoch !== epoch) return;
        set((state) => ({
          validationHistory: mergeHistory(server, state.validationHistory),
          historyStatus: 'ready',
          historyError: null,
        }));
      } catch (error) {
        const latest = getSession();
        if (latest.address !== address || latest.epoch !== epoch) return;
        logger.warn('[useVerifierStore] Unable to load validation history from API.', {
          error: errorMessage(error),
        });
        set({ historyStatus: 'error', historyError: errorMessage(error) });
      }
    },
  };
});

// Clear verifier-scoped history whenever the connected wallet changes.
let lastSessionAddress = getSession().address;
subscribeSession((session) => {
  if (session.address === lastSessionAddress) return;
  lastSessionAddress = session.address;
  if (!isApiEnabled()) return;
  useVerifierStore.setState({
    validationHistory: [],
    historyStatus: 'idle',
    historyError: null,
  });
});

export * from "./notificationPreferences";
