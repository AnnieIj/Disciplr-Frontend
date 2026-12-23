import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/test';
import { gotoProtected, gotoStable } from './visual/fixtures';
import { ROUTE_TITLES } from '../src/routes/titles';
import {
  ENFORCED_CSP_HEADER,
  REPORT_ONLY_CSP_HEADER,
  buildPreviewHeaders,
  parseCsp,
  readVercelConfig,
} from '../scripts/csp';

interface CspViolation {
  disposition: string;
  directive: string;
  blockedURI: string;
  documentURI: string;
  sourceFile: string;
  lineNumber: number;
  columnNumber: number;
  sample: string;
}

const PROTECTED_PATTERNS = new Set<string>([
  '/vaults/create',
  '/verifier/queue',
  '/verifier/queue/:vaultId',
]);

const CONCRETE_PARAMS: Record<string, string> = {
  '/vaults/:id': '/vaults/seed-vault-1',
  '/vaults/:id/transactions': '/vaults/seed-vault-1/transactions',
  '/verifier/queue/:vaultId': '/verifier/queue/v1',
  '/help/articles/:slug': '/help/articles/getting-started',
  '*': '/this-route-does-not-exist',
};

// Routes that are only mounted in visual-regression mode (import.meta.env.MODE === 'visual').
const SKIP_PATTERNS = new Set<string>(['/__visual__/crash']);

const ROUTES = ROUTE_TITLES.filter(({ path }) => !SKIP_PATTERNS.has(path)).map(
  ({ path, title }) => ({
    pattern: path,
    title,
    url: CONCRETE_PARAMS[path] ?? path,
    isProtected: PROTECTED_PATTERNS.has(path),
  }),
);

const vercelConfigPath = fileURLToPath(new URL('../vercel.json', import.meta.url));

function formatViolations(violations: CspViolation[]): string {
  if (violations.length === 0) return 'No CSP violations';
  return violations
    .map(
      (v) =>
        `${v.directive || 'unknown'} blocked ${v.blockedURI || '<inline>'} ` +
        `(${v.sourceFile || v.documentURI}:${v.lineNumber}:${v.columnNumber})` +
        (v.sample ? ` sample="${v.sample}"` : ''),
    )
    .join('\n');
}

/**
 * Installs a CSP violation collector before any page script executes. The
 * listener attaches to both document and window, de-duplicating the same event
 * object so bubbling cannot record a violation twice.
 */
async function installCspCollector(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const violations: Array<Record<string, unknown>> = [];
    const seen = new WeakSet<Event>();

    const record = (event: Event) => {
      if (seen.has(event)) return;
      seen.add(event);
      const violation = event as SecurityPolicyViolationEvent;
      violations.push({
        disposition: violation.disposition || 'enforce',
        directive: violation.effectiveDirective || violation.violatedDirective || '',
        blockedURI: violation.blockedURI || '',
        documentURI: violation.documentURI || '',
        sourceFile: violation.sourceFile || '',
        lineNumber: violation.lineNumber || 0,
        columnNumber: violation.columnNumber || 0,
        sample: violation.sample || '',
      });
    };

    document.addEventListener('securitypolicyviolation', record);
    window.addEventListener('securitypolicyviolation', record);
    (window as unknown as { __cspViolations: Array<Record<string, unknown>> }).__cspViolations =
      violations;
  });
}

async function readViolations(page: Page): Promise<CspViolation[]> {
  await page.waitForTimeout(50);
  return page.evaluate(
    () =>
      ((window as unknown as { __cspViolations?: CspViolation[] }).__cspViolations ?? []).slice(),
  );
}

async function expectNoViolations(page: Page): Promise<void> {
  // The Report-Only twin intentionally uses a stricter style-src to measure
  // inline-style usage, so only enforced violations fail the journey.
  const violations = (await readViolations(page)).filter(
    (violation) => violation.disposition !== 'report',
  );
  expect(
    violations,
    `Unexpected CSP violation(s):\n\n${formatViolations(violations)}`,
  ).toEqual([]);
}

test.describe('CSP enforcement', () => {
  test('preview server serves the enforced and Report-Only policies from vercel.json', async ({
    request,
  }) => {
    const response = await request.get('/');
    expect(response.ok()).toBe(true);

    const headers = response.headers();
    const enforced = headers[ENFORCED_CSP_HEADER.toLowerCase()];
    const reportOnly = headers[REPORT_ONLY_CSP_HEADER.toLowerCase()];

    const expected = buildPreviewHeaders(readVercelConfig(vercelConfigPath), {
      // Mirrors playwright.config.ts `webServer.env.VITE_API`.
      env: { VITE_API: 'http://localhost:4010/api' },
    });

    expect(enforced).toBe(expected[ENFORCED_CSP_HEADER]);
    expect(reportOnly).toBe(expected[REPORT_ONLY_CSP_HEADER]);

    const enforcedDirectives = parseCsp(enforced);
    const reportOnlyDirectives = parseCsp(reportOnly);

    expect(enforcedDirectives.get('frame-ancestors')).toEqual(["'none'"]);
    expect(enforcedDirectives.get('script-src')).toEqual(["'self'"]);
    expect(enforced).not.toContain("'unsafe-eval'");
    expect(enforcedDirectives.get('connect-src')).toContain('http://localhost:4010');
    expect(reportOnlyDirectives.get('style-src')).toEqual(["'self'"]);
    expect(enforcedDirectives.get('style-src')).toContain("'unsafe-inline'");
  });

  for (const route of ROUTES) {
    test(`${route.title} (${route.url}) has no CSP violations`, async ({ page }) => {
      await installCspCollector(page);

      if (route.isProtected) {
        await gotoProtected(page, route.url);
      } else {
        await gotoStable(page, route.url);
      }

      await expectNoViolations(page);
    });
  }

  test('Analytics PDF export runs under enforcement without violations', async ({ page }) => {
    await installCspCollector(page);
    await gotoStable(page, '/analytics');

    const exportButton = page.getByRole('button', { name: /PDF Report/i });
    await expect(exportButton).toBeEnabled();

    const downloadPromise = page.waitForEvent('download');
    await exportButton.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^disciplr-report-.*\.pdf$/);

    await expectWhenEnabled(page, exportButton);
    await expectNoViolations(page);
  });

  test('Freighter connect stub works under enforcement without violations', async ({ page }) => {
    await installCspCollector(page);
    await page.addInitScript(() => {
      window.addEventListener('message', (event) => {
        if (event.data?.source === 'FREIGHTER_EXTERNAL_MSG_REQUEST') {
          window.postMessage(
            {
              source: 'FREIGHTER_EXTERNAL_MSG_RESPONSE',
              messageId: event.data.messageId,
              messagedId: event.data.messageId,
              apiError: 'Freighter is not installed',
              error: 'Freighter is not installed',
            },
            '*',
          );
        }
      });
    });

    await page.goto('/');
    await page.getByRole('button', { name: /connect wallet/i }).first().click();

    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: /freighter/i }).click();
    await expect(page.getByRole('button', { name: /connection failed/i }).first()).toBeVisible();

    await expectNoViolations(page);
  });

  test('theme boot and Horizon balance fetch work under enforcement', async ({ page }) => {
    await installCspCollector(page);

    // Fulfil the Horizon request locally so the external-host guard stays intact
    // while CSP still validates the real origin against connect-src.
    await page.route('https://horizon-testnet.stellar.org/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ account_id: 'test-account', balances: [] }),
      }),
    );

    await page.goto('/');
    const bootState = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      colorScheme: document.documentElement.style.colorScheme,
    }));
    expect(['light', 'dark']).toContain(bootState.theme);
    expect(bootState.colorScheme).toBe(bootState.theme);

    const balanceResult = await page.evaluate(async () => {
      try {
        const res = await fetch(
          'https://horizon-testnet.stellar.org/accounts/GBVAQKGA5P4TIZSZJBS5AW3XNJOTYG6I3Y5CLIGCBBUZDHMVF7YE7XCQ',
        );
        return { ok: res.ok, status: res.status };
      } catch (error) {
        return { error: String(error) };
      }
    });
    expect(balanceResult).toEqual({ ok: true, status: 200 });

    await expectNoViolations(page);
  });
});

/** Waits until an export button leaves its loading state without relying on text. */
async function expectWhenEnabled(page: Page, button: ReturnType<Page['getByRole']>) {
  await expect
    .poll(async () => button.isEnabled(), { message: 'PDF export button did not settle' })
    .toBe(true);
  await page.waitForTimeout(50);
}
