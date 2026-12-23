// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCrossTabChannel, type CrossTabMessage } from '../crossTab';

class FakeBroadcastChannel {
  static buses = new Map<string, Set<FakeBroadcastChannel>>();
  name: string;
  onmessage: ((event: MessageEvent) => void) | null = null;

  constructor(name: string) {
    this.name = name;
    const bus = FakeBroadcastChannel.buses.get(name) ?? new Set();
    bus.add(this);
    FakeBroadcastChannel.buses.set(name, bus);
  }

  postMessage(data: unknown) {
    const bus = FakeBroadcastChannel.buses.get(this.name);
    if (!bus) return;
    for (const channel of bus) {
      if (channel === this) continue;
      channel.onmessage?.({ data } as MessageEvent);
    }
  }

  close() {
    FakeBroadcastChannel.buses.get(this.name)?.delete(this);
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  FakeBroadcastChannel.buses.clear();
});

describe('createCrossTabChannel', () => {
  it('delivers a message from instance A to instance B but not back to A', () => {
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    const a = createCrossTabChannel<CrossTabMessage>('test');
    const b = createCrossTabChannel<CrossTabMessage>('test');
    const receivedA = vi.fn();
    const receivedB = vi.fn();
    a.subscribe(receivedA);
    b.subscribe(receivedB);

    a.publish({ type: 'wallet:disconnected' });

    expect(receivedA).not.toHaveBeenCalled();
    expect(receivedB).toHaveBeenCalledTimes(1);
    expect(receivedB).toHaveBeenCalledWith({ type: 'wallet:disconnected' });

    a.close();
    b.close();
  });

  it('falls back to storage events when BroadcastChannel is undefined', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const a = createCrossTabChannel<CrossTabMessage>('fallback');
    const b = createCrossTabChannel<CrossTabMessage>('fallback');
    const receivedA = vi.fn();
    const receivedB = vi.fn();
    a.subscribe(receivedA);
    b.subscribe(receivedB);

    a.publish({ type: 'locale:changed', locale: 'es' });

    const key = 'disciplr:cross-tab:fallback';
    const raw = localStorage.getItem(key);
    expect(raw).toBeTruthy();
    window.dispatchEvent(
      new StorageEvent('storage', { key, newValue: raw }),
    );

    expect(receivedA).not.toHaveBeenCalled();
    expect(receivedB).toHaveBeenCalledTimes(1);
    expect(receivedB).toHaveBeenCalledWith({ type: 'locale:changed', locale: 'es' });

    a.close();
    b.close();
  });

  it('ignores storage events from its own source ID', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const a = createCrossTabChannel<CrossTabMessage>('self');
    const spy = vi.fn();
    a.subscribe(spy);

    a.publish({ type: 'wallet:disconnected' });
    const key = 'disciplr:cross-tab:self';
    const raw = localStorage.getItem(key);
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: raw }));

    expect(spy).not.toHaveBeenCalled();
    a.close();
  });

  it('ignores malformed storage payloads', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const a = createCrossTabChannel<CrossTabMessage>('malformed');
    const spy = vi.fn();
    a.subscribe(spy);

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'disciplr:cross-tab:malformed',
        newValue: '{not-json',
      }),
    );

    expect(spy).not.toHaveBeenCalled();
    a.close();
  });

  it('stops delivering messages after close', () => {
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    const a = createCrossTabChannel<CrossTabMessage>('closed');
    const b = createCrossTabChannel<CrossTabMessage>('closed');
    const receivedB = vi.fn();
    b.subscribe(receivedB);

    a.close();
    a.publish({ type: 'wallet:disconnected' });

    expect(receivedB).not.toHaveBeenCalled();
    b.close();
  });

  it('is a no-op when neither BroadcastChannel nor storage is available', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('denied');
      },
    });

    try {
      const channel = createCrossTabChannel<CrossTabMessage>('none');
      const spy = vi.fn();
      const unsubscribe = channel.subscribe(spy);
      expect(() => channel.publish({ type: 'wallet:disconnected' })).not.toThrow();
      expect(spy).not.toHaveBeenCalled();
      unsubscribe();
      channel.close();
    } finally {
      if (descriptor) {
        Object.defineProperty(window, 'localStorage', descriptor);
      }
    }
  });
});
