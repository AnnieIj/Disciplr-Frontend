// @vitest-environment jsdom
/**
 * Tests for the bounded error-report breadcrumb trail (#1806).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_BREADCRUMB_TEXT_LENGTH,
  MAX_BREADCRUMBS,
  addBreadcrumb,
  clearBreadcrumbs,
  getBreadcrumbs,
  isBreadcrumbRecordingEnabled,
  normaliseApiEndpoint,
  scrubBreadcrumbText,
  snapshotBreadcrumbs,
} from '../breadcrumbs';

const STELLAR_ADDRESS = `G${'A'.repeat(55)}`;

describe('breadcrumbs', () => {
  beforeEach(() => {
    clearBreadcrumbs();
  });

  afterEach(() => {
    vi.useRealTimers();
    clearBreadcrumbs();
  });

  it(`keeps only the newest ${MAX_BREADCRUMBS} entries`, () => {
    for (let index = 0; index < MAX_BREADCRUMBS + 5; index += 1) {
      addBreadcrumb({ kind: 'wallet', message: `event-${index}` });
    }

    const entries = getBreadcrumbs();
    expect(entries).toHaveLength(MAX_BREADCRUMBS);
    // Oldest five were dropped; the newest entry is last.
    expect(entries[0].message).toBe('event-5');
    expect(entries.at(-1)?.message).toBe(`event-${MAX_BREADCRUMBS + 4}`);
  });

  it('normalises API endpoint ids', () => {
    expect(normaliseApiEndpoint('/vaults/abc123/milestones/m1/validate')).toBe(
      '/vaults/:id/milestones/:id/validate',
    );
    expect(normaliseApiEndpoint('/vaults?creator=GABC&status=active')).toBe('/vaults');
    expect(normaliseApiEndpoint(`/vaults/${STELLAR_ADDRESS}`)).toBe('/vaults/:id');
    expect(normaliseApiEndpoint('/stats')).toBe('/stats');

    addBreadcrumb({ kind: 'api', message: 'api 500 /vaults/abc123/milestones/m1/validate' });
    expect(getBreadcrumbs()[0].message).toBe('api 500 /vaults/:id/milestones/:id/validate');
  });

  it('normalises route paths and strips query strings', () => {
    addBreadcrumb({ kind: 'route', message: '/vaults/abc123?tab=notes#top' });
    expect(getBreadcrumbs()[0].message).toBe('/vaults/:id');
  });

  it('redacts Stellar addresses from messages and details', () => {
    addBreadcrumb({
      kind: 'wallet',
      message: `wallet connected ${STELLAR_ADDRESS}`,
      detail: { source: STELLAR_ADDRESS },
    });

    const [entry] = getBreadcrumbs();
    expect(entry.message).toContain('[redacted-address]');
    expect(entry.message).not.toContain(STELLAR_ADDRESS);
    expect(entry.detail?.source).toBe('[redacted-address]');
    expect(scrubBreadcrumbText(`https://api.example.com/x?token=abc#frag`)).toBe(
      'https://api.example.com/x',
    );
  });

  it('caps each message length', () => {
    addBreadcrumb({ kind: 'connectivity', message: 'x'.repeat(500) });
    const [entry] = getBreadcrumbs();
    expect(entry.message.length).toBeLessThanOrEqual(MAX_BREADCRUMB_TEXT_LENGTH + 1);
    expect(entry.message.endsWith('…')).toBe(true);
  });

  it('reports timestamps relative to the snapshot time', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T10:00:00Z'));
    addBreadcrumb({ kind: 'wallet', message: 'wallet connected' });
    vi.setSystemTime(new Date('2026-12-23T10:00:01Z'));

    const snapshot = snapshotBreadcrumbs();
    expect(snapshot).toHaveLength(1);
    expect(snapshot[0].atMsAgo).toBe(1_000);
    expect(snapshot[0]).not.toHaveProperty('at');
  });

  it('clears the buffer', () => {
    addBreadcrumb({ kind: 'route', message: '/dashboard' });
    expect(getBreadcrumbs()).toHaveLength(1);
    clearBreadcrumbs();
    expect(getBreadcrumbs()).toEqual([]);
  });

  it('ignores empty or invalid messages instead of throwing', () => {
    expect(() => addBreadcrumb({ kind: 'route', message: '' })).not.toThrow();
    expect(() =>
      addBreadcrumb({ kind: 'route', message: undefined as unknown as string }),
    ).not.toThrow();
    expect(getBreadcrumbs()).toEqual([]);
  });

  it('records in dev (vitest) and exposes the dev-only debugging handle', () => {
    expect(isBreadcrumbRecordingEnabled()).toBe(true);
    addBreadcrumb({ kind: 'route', message: '/help' });
    expect(typeof window.__disciplrBreadcrumbs).toBe('function');
    expect(window.__disciplrBreadcrumbs?.()).toHaveLength(1);
  });
});
