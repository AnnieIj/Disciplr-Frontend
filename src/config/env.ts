// --------------------------------------------------------------------------
// Runtime environment configuration and validation helpers.
//
// Invariants:
//   1. Never read `import.meta.env.VITE_*` directly outside `src/config/`.
//   2. Validation helpers are pure functions of their arguments so they can
//      be tested without mutating `import.meta.env`.
//   3. Invalid configuration fails fast with a non-sensitive message (never
//      includes the offending value).
//
// Note: `scripts/viteEnv.ts` is strictly build-time (Node/Vite config) and
// intentionally kept separate from this browser runtime module.
// --------------------------------------------------------------------------

export const ENV_VALIDATION_ERROR = "ENV_VALIDATION_ERROR" as const;

export type EnvValidationError = typeof ENV_VALIDATION_ERROR;

export class EnvConfigError extends Error {
  public readonly code = ENV_VALIDATION_ERROR;
  constructor(message: string) {
    super(message);
    this.name = "EnvConfigError";
  }
}

const DEFAULT_API_BASE = "/api";

/**
 * Returns true when the value is a non-empty string after trimming.
 */
export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Returns true when the value is an absolute or relative HTTP(s) URL.
 * Rejects `javascript:`, `data:`, and other non-HTTP schemes.
 */
export function isValidApiBaseUrl(value: unknown): value is string {
  if (!isNonEmptyString(value)) return false;
  const trimmed = value.trim();
  // Relative path must start with a single slash and not a double slash.
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//") && !/[\r\n\t]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Resolves the API base URL from an environment object.
 *
 * - Omitted / empty -> defaults to `/api`.
 * - Valid absolute or relative URL -> returned trimmed.
 * - Invalid value -> throws EnvConfigError (fail fast, no value leaked).
 */
export function resolveApiBaseUrl(env: Partial<ImportMetaEnv> | undefined): string {
  const raw = env?.VITE_API;
  if (raw === undefined || raw === "") return DEFAULT_API_BASE;
  if (!isValidApiBaseUrl(raw)) {
    throw new EnvConfigError(
      "Invalid VITE_API configuration: expected an absolute http(s) URL or a relative path.",
    );
  }
  return raw.trim();
}

/**
 * Parses the comma-separated feature flag list.
 * - Omitted / empty -> empty set.
 * - Duplicates and whitespace are normalized.
 * - Entries must match /^[a-z0-9_-]+$/i.
 */
export function parseFeatureFlags(raw: string | undefined): ReadonlySet<string> {
  if (!isNonEmptyString(raw)) return new Set();
  const flags = new Set<string>();
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (trimmed === "") continue;
    if (!/^[a-z0-9_-]+$/i.test(trimmed)) {
      throw new EnvConfigError(
        "Invalid VITE_FEATURE_FLAGS entry: expected alphanumeric identifiers separated by commas.",
      );
    }
    flags.add(trimmed);
  }
  return flags;
}

/**
 * Returns the current environment label, defaulting to "development".
 * Rejects values that contain whitespace or non-identifier characters.
 */
export function resolveAppEnv(env: Partial<ImportMetaEnv> | undefined): string {
  const raw = env?.VITE_APP_ENV;
  if (!isNonEmptyString(raw)) return "development";
  const trimmed = raw.trim();
  if (!/^[a-z0-9_-]+$/i.test(trimmed)) {
    throw new EnvConfigError(
      "Invalid VITE_APP_ENV configuration: expected an identifier.",
    );
  }
  return trimmed;
}

export interface ValidatedEnv {
  readonly apiBaseUrl: string;
  readonly appEnv: string;
  readonly featureFlags: ReadonlySet<string>;
  readonly rawApiBase: string | undefined;
  readonly vitalsEndpoint: string | undefined;
  readonly vitalsSampleRate: string | undefined;
  readonly errorEndpoint: string | undefined;
  readonly errorSampleRate: string | undefined;
  readonly appVersion: string | undefined;
  readonly disciplrNetwork: string | undefined;
  readonly walletConnectTimeoutMs: string | undefined;
}

function readRawEnv(source?: Partial<ImportMetaEnv>): Partial<ImportMetaEnv> {
  if (source !== undefined) return source;
  try {
    return {
      VITE_API: import.meta.env.VITE_API,
      VITE_APP_ENV: import.meta.env.VITE_APP_ENV,
      VITE_FEATURE_FLAGS: import.meta.env.VITE_FEATURE_FLAGS,
      VITE_VITALS_ENDPOINT: import.meta.env.VITE_VITALS_ENDPOINT,
      VITE_VITALS_SAMPLE_RATE: import.meta.env.VITE_VITALS_SAMPLE_RATE,
      VITE_ERROR_ENDPOINT: import.meta.env.VITE_ERROR_ENDPOINT,
      VITE_ERROR_SAMPLE_RATE: import.meta.env.VITE_ERROR_SAMPLE_RATE,
      VITE_APP_VERSION: import.meta.env.VITE_APP_VERSION,
      VITE_DISCIPLR_NETWORK: import.meta.env.VITE_DISCIPLR_NETWORK,
      VITE_WALLET_CONNECT_TIMEOUT_MS: import.meta.env.VITE_WALLET_CONNECT_TIMEOUT_MS,
    };
  } catch {
    return {};
  }
}

/**
 * Validates and builds the runtime environment configuration object.
 * Throws `EnvConfigError` (with a non-sensitive message) on invalid values.
 */
export function buildEnv(source?: Partial<ImportMetaEnv>): ValidatedEnv {
  const raw = readRawEnv(source);
  return Object.freeze({
    apiBaseUrl: resolveApiBaseUrl(raw),
    appEnv: resolveAppEnv(raw),
    featureFlags: parseFeatureFlags(raw.VITE_FEATURE_FLAGS),
    rawApiBase: raw.VITE_API,
    vitalsEndpoint: raw.VITE_VITALS_ENDPOINT,
    vitalsSampleRate: raw.VITE_VITALS_SAMPLE_RATE,
    errorEndpoint: raw.VITE_ERROR_ENDPOINT,
    errorSampleRate: raw.VITE_ERROR_SAMPLE_RATE,
    appVersion: raw.VITE_APP_VERSION,
    disciplrNetwork: raw.VITE_DISCIPLR_NETWORK,
    walletConnectTimeoutMs: raw.VITE_WALLET_CONNECT_TIMEOUT_MS,
  });
}

/**
 * Lazily validated snapshot of the runtime environment for application code.
 * Reading `env` does not throw at module-import time so `bootstrap()` can
 * call `validateEnv()` and render the error UI on `EnvConfigError`.
 */
export const env = {
  get apiBase(): string | undefined {
    return readRawEnv().VITE_API;
  },
  get appEnv(): string | undefined {
    return readRawEnv().VITE_APP_ENV;
  },
  get featureFlags(): string | undefined {
    return readRawEnv().VITE_FEATURE_FLAGS;
  },
  get vitalsEndpoint(): string | undefined {
    return readRawEnv().VITE_VITALS_ENDPOINT;
  },
  get vitalsSampleRate(): string | undefined {
    return readRawEnv().VITE_VITALS_SAMPLE_RATE;
  },
  get errorEndpoint(): string | undefined {
    return readRawEnv().VITE_ERROR_ENDPOINT;
  },
  get errorSampleRate(): string | undefined {
    return readRawEnv().VITE_ERROR_SAMPLE_RATE;
  },
  get appVersion(): string | undefined {
    return readRawEnv().VITE_APP_VERSION;
  },
  get disciplrNetwork(): string | undefined {
    return readRawEnv().VITE_DISCIPLR_NETWORK;
  },
  get walletConnectTimeoutMs(): string | undefined {
    return readRawEnv().VITE_WALLET_CONNECT_TIMEOUT_MS;
  },
};

export function validateEnv(source?: Partial<ImportMetaEnv>): ValidatedEnv {
  return buildEnv(source);
}
