import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import {
  CSP_REPORT_GROUP,
  ENFORCED_CSP_HEADER,
  REPORTING_ENDPOINTS_HEADER,
  REPORT_ONLY_CSP_HEADER,
  addCspSources,
  buildPreviewHeaders,
  getCatchAllHeaders,
  parseCsp,
  readVercelConfig,
  serializeCsp,
  toHttpUrl,
  toOrigin,
} from '../csp';

const vercelPath = fileURLToPath(new URL('../../vercel.json', import.meta.url));

function loadConfig() {
  return readVercelConfig(vercelPath);
}

describe('vercel.json CSP configuration', () => {
  it('ships an enforced Content-Security-Policy header with frame-ancestors none', () => {
    const headers = getCatchAllHeaders(loadConfig());
    const enforced = headers[ENFORCED_CSP_HEADER];

    expect(enforced).toBeTypeOf('string');
    const directives = parseCsp(enforced!);
    expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
    expect(directives.get('default-src')).toEqual(["'self'"]);
    expect(directives.get('script-src')).toEqual(["'self'"]);
    expect(directives.get('base-uri')).toEqual(["'self'"]);
    expect(enforced).not.toContain("'unsafe-eval'");
  });

  it('includes the extended directives required for exports and workers', () => {
    const enforced = getCatchAllHeaders(loadConfig())[ENFORCED_CSP_HEADER]!;
    const directives = parseCsp(enforced);

    expect(directives.get('img-src')).toEqual(["'self'", 'data:', 'blob:']);
    expect(directives.get('worker-src')).toEqual(["'self'"]);
    expect(directives.get('form-action')).toEqual(["'self'"]);
    expect(directives.get('style-src')).toEqual(["'self'", "'unsafe-inline'"]);

    const connect = directives.get('connect-src') ?? [];
    expect(connect).toContain("'self'");
    expect(connect).toContain('https://horizon-testnet.stellar.org');
    expect(connect).toContain('https://horizon.stellar.org');
    expect(connect).toContain('https://disciplr-api.vercel.app');
  });

  it('keeps a Report-Only twin with a stricter style-src and the same other policy', () => {
    const headers = getCatchAllHeaders(loadConfig());
    const enforced = parseCsp(headers[ENFORCED_CSP_HEADER]!);
    const reportOnly = parseCsp(headers[REPORT_ONLY_CSP_HEADER]!);

    expect(reportOnly.get('style-src')).toEqual(["'self'"]);
    expect(enforced.get('style-src')).toContain("'unsafe-inline'");

    for (const [name, values] of enforced) {
      if (name === 'style-src') continue;
      expect(reportOnly.get(name)).toEqual(values);
    }
    expect(reportOnly.size).toBe(enforced.size);
  });
});

describe('CSP parsing and preview header builder', () => {
  it('round-trips a policy through parseCsp and serializeCsp', () => {
    const policy = "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'";
    expect(serializeCsp(parseCsp(policy))).toBe(policy);
  });

  it('adds unique sources to an existing directive without changing order', () => {
    const policy = "default-src 'self'; connect-src 'self' https://api.example.com";
    expect(addCspSources(policy, 'connect-src', ['https://api.example.com', 'https://other.example.com'])).toBe(
      "default-src 'self'; connect-src 'self' https://api.example.com https://other.example.com",
    );
    expect(addCspSources(policy, 'connect-src', [])).toBe(policy);
  });

  it('mirrors vercel.json and adds the configured VITE_API and error endpoint origins', () => {
    const config = loadConfig();
    const baseHeaders = getCatchAllHeaders(config);
    const headers = buildPreviewHeaders(config, {
      env: {
        VITE_API: 'http://localhost:4010/api',
        VITE_ERROR_ENDPOINT: 'https://errors.example.com/collect',
      },
    });

    for (const headerName of [ENFORCED_CSP_HEADER, REPORT_ONLY_CSP_HEADER]) {
      const directives = parseCsp(headers[headerName]);
      const connect = directives.get('connect-src') ?? [];
      expect(connect).toContain('http://localhost:4010');
      expect(connect).toContain('https://errors.example.com');
      expect(connect).toContain('https://disciplr-api.vercel.app');
      expect(directives.get('report-uri')).toEqual(['https://errors.example.com/collect']);
      expect(directives.get('report-to')).toEqual([CSP_REPORT_GROUP]);
    }

    expect(headers[REPORTING_ENDPOINTS_HEADER]).toBe(
      `${CSP_REPORT_GROUP}="https://errors.example.com/collect"`,
    );
    expect(headers['X-Content-Type-Options']).toBe(baseHeaders['X-Content-Type-Options']);
    expect(headers['X-Frame-Options']).toBe(baseHeaders['X-Frame-Options']);
  });

  it('leaves the base policy untouched when optional env values are missing or invalid', () => {
    const config = loadConfig();
    const base = getCatchAllHeaders(config);
    const headers = buildPreviewHeaders(config, {
      env: {
        VITE_API: '/api',
        VITE_ERROR_ENDPOINT: 'javascript:alert(1)',
      },
    });

    expect(headers[ENFORCED_CSP_HEADER]).toBe(base[ENFORCED_CSP_HEADER]);
    expect(headers[REPORT_ONLY_CSP_HEADER]).toBe(base[REPORT_ONLY_CSP_HEADER]);
    expect(headers[REPORTING_ENDPOINTS_HEADER]).toBeUndefined();
  });

  it('rejects non-http(s) URLs and credential-bearing URLs', () => {
    expect(toHttpUrl('https://errors.example.com/collect')).toBe('https://errors.example.com/collect');
    expect(toHttpUrl('javascript:alert(1)')).toBeNull();
    expect(toHttpUrl('https://user:pass@errors.example.com/collect')).toBeNull();
    expect(toOrigin('http://localhost:4010/api')).toBe('http://localhost:4010');
    expect(toOrigin('/api')).toBeNull();
  });
});
