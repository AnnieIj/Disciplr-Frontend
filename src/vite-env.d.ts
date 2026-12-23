/// <reference types="vite/client" />

// --------------------------------------------------------------------------
// Environment variable contract for the Vault app.
//
// Invariants:
//   1. Only Vault-prefixed vars are exposed to the client bundle.
//      (Vault vars are inlined at build time and are visible to anyone
//       who downloads the bundle.)
//   2. Values are validated at access time via `src/config/env.ts`.
//      Never read `import.meta.env` directly from application code.
//   3. A missing or invalid required variable fails fast with a
//      non-sensitive message (no values leaked into logs).
//
// Build-time env helpers live separately in `scripts/viteEnv.ts`.
// --------------------------------------------------------------------------

interface ImportMetaEnv {
  /** Base URL of the API gateway. Optional; defaults to a relative path. */
  readonly VITE_API: string | undefined;
  /** Public identifier for the deployed environment. */
  readonly VITE_APP_ENV: string | undefined;
  /** Feature flag gate for experimental UI. */
  readonly VITE_FEATURE_FLAGS: string | undefined;
  /** Opt-in web-vitals collection endpoint; unset disables sending. */
  readonly VITE_VITALS_ENDPOINT: string | undefined;
  /** Web-vitals sampling rate (0..1); defaults to 0.1 when unset/invalid. */
  readonly VITE_VITALS_SAMPLE_RATE: string | undefined;
  /** Opt-in error-reporting endpoint; unset disables sending. */
  readonly VITE_ERROR_ENDPOINT: string | undefined;
  /** Error-report sampling rate (0..1); defaults to 0.1 when unset/invalid. */
  readonly VITE_ERROR_SAMPLE_RATE: string | undefined;
  /** Public app version included with opt-in error reports. */
  readonly VITE_APP_VERSION: string | undefined;
  /** Expected Stellar network (`TESTNET` or `PUBLIC`). */
  readonly VITE_DISCIPLR_NETWORK: string | undefined;
  /** Optional wallet connect timeout override in milliseconds. */
  readonly VITE_WALLET_CONNECT_TIMEOUT_MS: string | undefined;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare global {
  const __DISCIPLR_APP_VERSION__: string | undefined;
}
