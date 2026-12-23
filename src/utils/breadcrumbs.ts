/**
 * breadcrumbs.ts
 *
 * Bounded breadcrumb trail for error reports (#1806): the last few routes,
 * API failures, connectivity transitions and wallet events leading up to a
 * crash, attached to the payload sent by `errorReporter`.
 *
 * Invariants:
 * - Never contains addresses, ids, query strings, notes or tokens: text is
 *   scrubbed (StrKeys redacted, query/hash stripped) and path ids are
 *   replaced by their pattern (`/vaults/:id`, `/vaults/:id/milestones/:id/validate`).
 * - Memory is bounded: at most MAX_BREADCRUMBS entries, each message capped at
 *   MAX_BREADCRUMB_TEXT_LENGTH.
 * - Recording is a no-op when error reporting is not configured outside dev
 *   (mirrors `resolveErrorEndpoint() === undefined`).
 * - Never throws: breadcrumbs must not become a second fault.
 */

import { normalisePathname, resolveVitalsEndpoint } from './vitalsSink';

/** Maximum number of breadcrumbs kept (oldest dropped first). */
export const MAX_BREADCRUMBS = 20;
/** Maximum characters kept per breadcrumb message. */
export const MAX_BREADCRUMB_TEXT_LENGTH = 120;

export type BreadcrumbKind = 'route' | 'api' | 'connectivity' | 'wallet';

export type BreadcrumbDetailValue = string | number | boolean;

export interface Breadcrumb {
  kind: BreadcrumbKind;
  /** Epoch milliseconds when the breadcrumb was recorded. */
  at: number;
  message: string;
  detail?: Record<string, BreadcrumbDetailValue>;
}

/** Snapshot entry as attached to an error report: timestamps relative to it. */
export interface BreadcrumbSnapshotEntry {
  kind: BreadcrumbKind;
  message: string;
  detail?: Record<string, BreadcrumbDetailValue>;
  /** Milliseconds before the report time (≥ 0). */
  atMsAgo: number;
}

const STELLAR_STRKEY_PATTERN = /\b[GCSM][A-Z2-7]{55}\b/g;
const HEX_ID_PATTERN = /\b(?:0x)?[0-9a-f]{16,}\b/gi;

const buffer: Breadcrumb[] = [];

function isDev(): boolean {
  try {
    return Boolean(import.meta.env?.DEV);
  } catch {
    return false;
  }
}

function isErrorEndpointConfigured(): boolean {
  try {
    return (
      resolveVitalsEndpoint({ VITE_VITALS_ENDPOINT: import.meta.env?.VITE_ERROR_ENDPOINT }) !==
      undefined
    );
  } catch {
    return false;
  }
}

/** True when breadcrumbs are recorded (dev, or error reporting configured). */
export function isBreadcrumbRecordingEnabled(): boolean {
  try {
    return isDev() || isErrorEndpointConfigured();
  } catch {
    return false;
  }
}

/** Truncates to `max` characters, appending an ellipsis when cut. */
export function capText(value: string, max: number = MAX_BREADCRUMB_TEXT_LENGTH): string {
  const text = typeof value === 'string' ? value : '';
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

/**
 * Redacts anything that must never leave the device: Stellar StrKeys,
 * hex-encoded ids, and URL query strings / fragments.
 */
export function scrubBreadcrumbText(value: string): string {
  return capText(
    (typeof value === 'string' ? value : '')
      .replace(STELLAR_STRKEY_PATTERN, '[redacted-address]')
      .replace(HEX_ID_PATTERN, '[redacted-id]')
      .replace(/(\bhttps?:\/\/[^\s?#]+)[?#][^\s]*/gi, '$1')
      .replace(/([?&](?:wallet|address|token|secret|key|account|amount|q|query|note)=)[^\s&#]+/gi, '$1[redacted-query]'),
  );
}

/**
 * Normalises an API endpoint to its pattern: query strings are dropped and
 * id-like segments (anything containing a digit, or a long opaque token) are
 * replaced by `:id`, e.g. `/vaults/abc123/milestones/m1/validate` →
 * `/vaults/:id/milestones/:id/validate`.
 */
export function normaliseApiEndpoint(path: string): string {
  const raw = typeof path === 'string' ? path : '';
  const withoutQuery = raw.split(/[?#]/)[0] || '/';
  const segments = withoutQuery
    .split('/')
    .map((segment) => {
      if (segment === '') return null;
      const hasStrkey = STELLAR_STRKEY_PATTERN.test(segment);
      STELLAR_STRKEY_PATTERN.lastIndex = 0;
      const isIdLike = hasStrkey || /[0-9]/.test(segment) || segment.length > 24;
      return isIdLike ? ':id' : segment;
    })
    .filter((segment): segment is string => segment !== null);
  return `/${segments.join('/')}`;
}

/** Scrubs and pattern-normalises a breadcrumb message for its kind. */
function normaliseBreadcrumbMessage(kind: BreadcrumbKind, message: string): string {
  const scrubbed = scrubBreadcrumbText(message);
  if (kind === 'route') {
    return capText(normalisePathname(scrubbed));
  }
  if (kind === 'api') {
    const match = /^(.*?)(\/\S*)$/.exec(scrubbed);
    if (match) {
      return capText(`${match[1]}${normaliseApiEndpoint(match[2])}`);
    }
  }
  return scrubbed;
}

/** Records a breadcrumb. No-op when recording is disabled or input is invalid. */
export function addBreadcrumb(
  input: Pick<Breadcrumb, 'kind' | 'message'> & { detail?: Record<string, BreadcrumbDetailValue> },
): void {
  try {
    if (!isBreadcrumbRecordingEnabled()) return;
    if (!input || typeof input.message !== 'string' || input.message.length === 0) return;

    const entry: Breadcrumb = {
      kind: input.kind,
      at: Date.now(),
      message: normaliseBreadcrumbMessage(input.kind, input.message),
    };
    if (input.detail && typeof input.detail === 'object') {
      const detail: Record<string, BreadcrumbDetailValue> = {};
      for (const [key, value] of Object.entries(input.detail)) {
        if (typeof value === 'string') detail[key] = capText(scrubBreadcrumbText(value));
        else if (typeof value === 'number' || typeof value === 'boolean') detail[key] = value;
      }
      if (Object.keys(detail).length > 0) entry.detail = detail;
    }

    buffer.push(entry);
    if (buffer.length > MAX_BREADCRUMBS) {
      buffer.splice(0, buffer.length - MAX_BREADCRUMBS);
    }
  } catch {
    // Breadcrumbs must never break the caller.
  }
}

/** Copy of the recorded breadcrumbs, oldest first (absolute timestamps). */
export function getBreadcrumbs(): Breadcrumb[] {
  return buffer.map((entry) => ({ ...entry, ...(entry.detail ? { detail: { ...entry.detail } } : {}) }));
}

/** Breadcrumbs with timestamps relative to `now`, for attaching to a report. */
export function snapshotBreadcrumbs(now: number = Date.now()): BreadcrumbSnapshotEntry[] {
  const reference = Number.isFinite(now) ? now : Date.now();
  return getBreadcrumbs().map((entry) => ({
    kind: entry.kind,
    message: entry.message,
    ...(entry.detail ? { detail: entry.detail } : {}),
    atMsAgo: Math.max(0, reference - entry.at),
  }));
}

export function clearBreadcrumbs(): void {
  buffer.length = 0;
}

declare global {
  interface Window {
    __disciplrBreadcrumbs?: () => Breadcrumb[];
  }
}

// Dev-only debugging handle; production builds expose nothing.
if (isDev() && typeof window !== 'undefined') {
  window.__disciplrBreadcrumbs = getBreadcrumbs;
}
