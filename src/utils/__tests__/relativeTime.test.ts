import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setTestLocale } from '../format';
import { formatRelativeTime } from '../relativeTime';

describe('formatRelativeTime', () => {
  beforeEach(() => {
    setTestLocale('en-US');
  });

  afterEach(() => {
    setTestLocale(null);
  });

  it('formats past dates relative to the pinned reference time', () => {
    const now = Date.parse('2026-01-15T12:00:00Z');
    expect(formatRelativeTime(now - 60_000, now)).toBe('1 minute ago');
  });

  it('formats future dates relative to the pinned reference time', () => {
    const now = Date.parse('2026-01-15T12:00:00Z');
    expect(formatRelativeTime(now + 3_600_000, now)).toBe('in 1 hour');
  });

  it('returns a stable invalid-date label', () => {
    expect(formatRelativeTime('not-a-date', Date.now())).toBe('Invalid date');
  });
});
