import { readFileSync } from 'node:fs';

export const ENFORCED_CSP_HEADER = 'Content-Security-Policy';
export const REPORT_ONLY_CSP_HEADER = 'Content-Security-Policy-Report-Only';
export const REPORTING_ENDPOINTS_HEADER = 'Reporting-Endpoints';
export const CSP_REPORT_GROUP = 'csp-endpoint';

export interface HeaderEntry {
  key: string;
  value: string;
}

export interface HeaderRule {
  source: string;
  headers: HeaderEntry[];
}

export interface VercelConfig {
  headers?: HeaderRule[];
}

export type CspDirectives = Map<string, string[]>;
export type HeaderMap = Record<string, string>;

/**
 * Reads `vercel.json` so the preview server and tests use the same source of
 * truth as the deployed headers.
 */
export function readVercelConfig(filePath: string): VercelConfig {
  const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('vercel.json must contain an object');
  }
  return parsed as VercelConfig;
}

/** Returns the headers configured for the catch-all `/(.*)` rule. */
export function getCatchAllHeaders(config: VercelConfig): HeaderMap {
  const rule =
    config.headers?.find((entry) => entry.source === '/(.*)') ??
    config.headers?.[0];
  if (!rule || !Array.isArray(rule.headers)) {
    return {};
  }

  const headers: HeaderMap = {};
  for (const { key, value } of rule.headers) {
    if (typeof key === 'string' && typeof value === 'string') {
      headers[key] = value;
    }
  }
  return headers;
}

/** Parses a CSP header value into an ordered directive map. */
export function parseCsp(policy: string): CspDirectives {
  const directives: CspDirectives = new Map();
  for (const part of policy.split(';')) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) continue;
    const name = tokens[0].toLowerCase();
    directives.set(name, tokens.slice(1));
  }
  return directives;
}

/** Serialises a directive map back into a CSP header value. */
export function serializeCsp(directives: CspDirectives): string {
  return Array.from(directives.entries())
    .map(([name, values]) => [name, ...values].join(' '))
    .join('; ');
}

/** Adds unique source expressions to a directive. */
export function addCspSources(
  policy: string,
  directiveName: string,
  sources: readonly string[],
): string {
  const uniqueSources = Array.from(new Set(sources.map((source) => source.trim()).filter(Boolean)));
  if (uniqueSources.length === 0) return policy;

  const directives = parseCsp(policy);
  const name = directiveName.toLowerCase();
  const existing = directives.get(name);
  if (!existing) return policy;
  directives.set(name, Array.from(new Set([...existing, ...uniqueSources])));
  return serializeCsp(directives);
}

/** Adds unique source expressions, creating the directive when it is absent. */
export function upsertCspSources(
  policy: string,
  directiveName: string,
  sources: readonly string[],
): string {
  const uniqueSources = Array.from(new Set(sources.map((source) => source.trim()).filter(Boolean)));
  if (uniqueSources.length === 0) return policy;

  const directives = parseCsp(policy);
  const name = directiveName.toLowerCase();
  const existing = directives.get(name) ?? [];
  directives.set(name, Array.from(new Set([...existing, ...uniqueSources])));
  return serializeCsp(directives);
}

/** Returns an absolute http(s) URL when valid, otherwise null. */
export function toHttpUrl(value: string | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

/** Returns the origin of a configured http(s) URL, otherwise null. */
export function toOrigin(value: string | undefined): string | null {
  const url = toHttpUrl(value);
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export interface PreviewHeaderOptions {
  env?: Record<string, string | undefined>;
}

/**
 * Builds the headers the Vite preview server applies. It starts from the
 * `vercel.json` catch-all headers and only adds runtime origins that the
 * deployment config cannot know about:
 *
 * - `VITE_API` origin -> `connect-src`
 * - `VITE_ERROR_ENDPOINT` -> `connect-src`, `report-uri`, `report-to`, and
 *   the matching `Reporting-Endpoints` header.
 */
export function buildPreviewHeaders(
  config: VercelConfig,
  options: PreviewHeaderOptions = {},
): HeaderMap {
  const headers = getCatchAllHeaders(config);
  const env = options.env ?? {};
  const extraConnectSources = [
    toOrigin(env.VITE_API),
    toOrigin(env.VITE_ERROR_ENDPOINT),
  ].filter((value): value is string => value !== null);
  const reportEndpoint = toHttpUrl(env.VITE_ERROR_ENDPOINT);

  for (const headerName of [ENFORCED_CSP_HEADER, REPORT_ONLY_CSP_HEADER]) {
    const policy = headers[headerName];
    if (!policy) continue;

    let updated = addCspSources(policy, 'connect-src', extraConnectSources);
    if (reportEndpoint) {
      updated = upsertCspSources(updated, 'report-uri', [reportEndpoint]);
      updated = upsertCspSources(updated, 'report-to', [CSP_REPORT_GROUP]);
    }
    headers[headerName] = updated;
  }

  if (reportEndpoint) {
    headers[REPORTING_ENDPOINTS_HEADER] = `${CSP_REPORT_GROUP}="${reportEndpoint}"`;
  }

  return headers;
}
