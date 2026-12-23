import { describe, expect, it } from 'vitest';
import {
  ENV_VALIDATION_ERROR,
  EnvConfigError,
  buildEnv,
  isNonEmptyString,
  isValidApiBaseUrl,
  parseFeatureFlags,
  resolveApiBaseUrl,
  resolveAppEnv,
} from '../env';

describe('src/config/env', () => {
  describe('isNonEmptyString', () => {
    it('returns true for non-empty strings', () => {
      expect(isNonEmptyString('abc')).toBe(true);
      expect(isNonEmptyString(' a ')).toBe(true);
    });

    it('returns false for empty, whitespace, and non-strings', () => {
      expect(isNonEmptyString('')).toBe(false);
      expect(isNonEmptyString('   ')).toBe(false);
      expect(isNonEmptyString(undefined)).toBe(false);
      expect(isNonEmptyString(null)).toBe(false);
      expect(isNonEmptyString(123)).toBe(false);
    });
  });

  describe('isValidApiBaseUrl', () => {
    it('accepts absolute http(s) URLs and relative paths', () => {
      expect(isValidApiBaseUrl('https://api.example.com')).toBe(true);
      expect(isValidApiBaseUrl('http://localhost:3000/api')).toBe(true);
      expect(isValidApiBaseUrl('/api')).toBe(true);
      expect(isValidApiBaseUrl('/v1/api')).toBe(true);
    });

    it('rejects non-http schemes, protocol-relative URLs, and invalid values', () => {
      expect(isValidApiBaseUrl('ftp://x')).toBe(false);
      expect(isValidApiBaseUrl('javascript:alert(1)')).toBe(false);
      expect(isValidApiBaseUrl('data:text/plain,hi')).toBe(false);
      expect(isValidApiBaseUrl('//evil.com/api')).toBe(false);
      expect(isValidApiBaseUrl('/api\nheader')).toBe(false);
      expect(isValidApiBaseUrl('')).toBe(false);
    });
  });

  describe('resolveApiBaseUrl', () => {
    it('defaults to /api when omitted or empty', () => {
      expect(resolveApiBaseUrl(undefined)).toBe('/api');
      expect(resolveApiBaseUrl({})).toBe('/api');
      expect(resolveApiBaseUrl({ VITE_API: '' })).toBe('/api');
    });

    it('returns trimmed valid URLs', () => {
      expect(resolveApiBaseUrl({ VITE_API: '  https://api.example.com/v1  ' })).toBe(
        'https://api.example.com/v1',
      );
      expect(resolveApiBaseUrl({ VITE_API: ' /api ' })).toBe('/api');
    });

    it('throws EnvConfigError without leaking the offending value', () => {
      let caught: unknown;
      try {
        resolveApiBaseUrl({ VITE_API: 'ftp://x' });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(EnvConfigError);
      expect((caught as EnvConfigError).code).toBe(ENV_VALIDATION_ERROR);
      expect((caught as EnvConfigError).message).not.toContain('ftp://x');
    });
  });

  describe('parseFeatureFlags', () => {
    it('returns an empty set when omitted or empty', () => {
      expect(parseFeatureFlags(undefined)).toEqual(new Set());
      expect(parseFeatureFlags('')).toEqual(new Set());
      expect(parseFeatureFlags(' , , ')).toEqual(new Set());
    });

    it('deduplicates and trims valid flags', () => {
      expect(parseFeatureFlags('a, b,a')).toEqual(new Set(['a', 'b']));
      expect(parseFeatureFlags('flag_1, flag-2')).toEqual(new Set(['flag_1', 'flag-2']));
    });

    it('throws EnvConfigError without leaking the offending flag', () => {
      let caught: unknown;
      try {
        parseFeatureFlags('good, bad!flag');
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(EnvConfigError);
      expect((caught as EnvConfigError).message).not.toContain('bad!flag');
    });
  });

  describe('resolveAppEnv', () => {
    it('defaults to development when omitted or empty', () => {
      expect(resolveAppEnv(undefined)).toBe('development');
      expect(resolveAppEnv({})).toBe('development');
      expect(resolveAppEnv({ VITE_APP_ENV: '   ' })).toBe('development');
    });

    it('returns trimmed valid identifier', () => {
      expect(resolveAppEnv({ VITE_APP_ENV: ' production ' })).toBe('production');
      expect(resolveAppEnv({ VITE_APP_ENV: 'staging-1' })).toBe('staging-1');
    });

    it('throws EnvConfigError without leaking the offending value', () => {
      let caught: unknown;
      try {
        resolveAppEnv({ VITE_APP_ENV: 'bad env!' });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(EnvConfigError);
      expect((caught as EnvConfigError).message).not.toContain('bad env!');
    });
  });

  describe('buildEnv', () => {
    it('builds a frozen validated environment object', () => {
      const result = buildEnv({
        VITE_API: 'https://api.example.com',
        VITE_APP_ENV: 'staging',
        VITE_FEATURE_FLAGS: 'alpha, beta, alpha',
        VITE_DISCIPLR_NETWORK: 'PUBLIC',
      });
      expect(Object.isFrozen(result)).toBe(true);
      expect(result.apiBaseUrl).toBe('https://api.example.com');
      expect(result.appEnv).toBe('staging');
      expect(result.featureFlags).toEqual(new Set(['alpha', 'beta']));
      expect(result.disciplrNetwork).toBe('PUBLIC');
    });
  });
});
