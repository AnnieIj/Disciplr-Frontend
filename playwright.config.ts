import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  // Visual regression specs run only via playwright.visual.config.ts
  // (pnpm run test:visual / .github/workflows/visual.yml).
  testIgnore: ['**/visual/**'],
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
      },
    },
    {
      name: 'firefox',
      // Cross-browser journeys; the a11y sweep stays Chromium-only.
      testMatch: [
        '**/journeys.spec.ts',
        '**/theme.spec.ts',
        '**/notifications.spec.ts',
      ],
      use: {
        ...devices['Desktop Firefox'],
      },
    },
    {
      name: 'webkit',
      // Cross-browser journeys; the a11y sweep stays Chromium-only.
      testMatch: [
        '**/journeys.spec.ts',
        '**/theme.spec.ts',
        '**/notifications.spec.ts',
      ],
      use: {
        ...devices['Desktop Safari'],
      },
    },
  ],
  webServer: {
    command: 'pnpm run build && pnpm run preview -- --port 4173 --strictPort',
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      VITE_API: 'http://localhost:4010/api',
      // Verifier decisions submit immediately in e2e (no 5s undo window).
      VITE_DECISION_UNDO_MS: '0',
    },
  },
});
