/**
 * Lightweight cross-tab messaging channel.
 *
 * Uses BroadcastChannel when available and falls back to a `storage` event
 * listener when it is not. Every channel tags outgoing messages with a unique
 * source ID so it never handles its own publishes. When neither transport is
 * available the channel is a no-op, which keeps SSR and restricted-storage
 * environments safe.
 */

export type CrossTabMessage =
  | { type: 'wallet:disconnected' }
  | { type: 'notifications:state'; address: string }
  | { type: 'locale:changed'; locale: string };

export interface CrossTabChannel<T> {
  publish: (message: T) => void;
  subscribe: (handler: (message: T) => void) => () => void;
  close: () => void;
}

interface Envelope<T> {
  sourceId: string;
  message: T;
  nonce: number;
}

const CHANNEL_PREFIX = 'disciplr:cross-tab:';

let channelCounter = 0;

/** Unique ID for one channel instance; generated once at creation. */
function createSourceId(): string {
  channelCounter += 1;
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `tab-${channelCounter}-${random}`;
}

function getBroadcastChannelCtor(): typeof BroadcastChannel | null {
  try {
    if (typeof BroadcastChannel === 'function') return BroadcastChannel;
    const candidate = (globalThis as { BroadcastChannel?: unknown }).BroadcastChannel;
    return typeof candidate === 'function'
      ? (candidate as typeof BroadcastChannel)
      : null;
  } catch {
    return null;
  }
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    const candidate = (globalThis as { localStorage?: Storage }).localStorage;
    return candidate ?? null;
  } catch {
    // Access can throw in private mode or sandboxed iframes.
    return null;
  }
}

function isEnvelope<T>(value: unknown): value is Envelope<T> {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.sourceId === 'string' &&
    typeof candidate.nonce === 'number' &&
    'message' in candidate
  );
}

export function createCrossTabChannel<T = CrossTabMessage>(
  name: string,
): CrossTabChannel<T> {
  const sourceId = createSourceId();
  const handlers = new Set<(message: T) => void>();
  let closed = false;
  let nonce = 0;

  const emit = (message: T) => {
    if (closed) return;
    for (const handler of handlers) {
      try {
        handler(message);
      } catch {
        // A failing subscriber must not break the other subscribers.
      }
    }
  };

  const dispatchEnvelope = (envelope: Envelope<T>) => {
    if (closed || envelope.sourceId === sourceId) return;
    emit(envelope.message);
  };

  const BroadcastCtor = getBroadcastChannelCtor();
  let broadcast: BroadcastChannel | null = null;
  if (BroadcastCtor) {
    try {
      broadcast = new BroadcastCtor(`${CHANNEL_PREFIX}${name}`);
      broadcast.onmessage = (event: MessageEvent) => {
        if (isEnvelope<T>(event.data)) {
          dispatchEnvelope(event.data);
        }
      };
    } catch {
      broadcast = null;
    }
  }

  let storage: Storage | null = null;
  let storageKey = '';
  let onStorage: ((event: StorageEvent) => void) | null = null;

  if (!broadcast) {
    storage = getStorage();
    if (storage) {
      storageKey = `${CHANNEL_PREFIX}${name}`;
      onStorage = (event: StorageEvent) => {
        if (event.key !== storageKey || typeof event.newValue !== 'string') return;
        try {
          const parsed: unknown = JSON.parse(event.newValue);
          if (isEnvelope<T>(parsed)) {
            dispatchEnvelope(parsed);
          }
        } catch {
          // Ignore malformed payloads from other origins/tabs.
        }
      };
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('storage', onStorage);
      } else if (typeof globalThis.addEventListener === 'function') {
        globalThis.addEventListener('storage', onStorage as EventListener);
      }
    }
  }

  return {
    publish(message: T) {
      if (closed) return;
      nonce += 1;
      const envelope: Envelope<T> = { sourceId, message, nonce };
      if (broadcast) {
        try {
          broadcast.postMessage(envelope);
        } catch {
          // Channel may have been closed by the browser; treat as no-op.
        }
        return;
      }
      if (storage) {
        try {
          storage.setItem(storageKey, JSON.stringify(envelope));
        } catch {
          // Storage can fail (quota/private mode); cross-tab sync is best effort.
        }
      }
    },
    subscribe(handler: (message: T) => void) {
      if (closed) return () => {};
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
    close() {
      if (closed) return;
      closed = true;
      handlers.clear();
      if (broadcast) {
        try {
          broadcast.onmessage = null;
          broadcast.close();
        } catch {
          // Ignore close errors from an already-closed channel.
        }
        broadcast = null;
      }
      if (storage && onStorage) {
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
          window.removeEventListener('storage', onStorage);
        } else if (typeof globalThis.removeEventListener === 'function') {
          globalThis.removeEventListener('storage', onStorage as EventListener);
        }
        onStorage = null;
        storage = null;
      }
    },
  };
}
