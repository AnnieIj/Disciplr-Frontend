import { en } from './en';
import type {
  Locale,
  MessageKey,
  PartialMessageCatalog,
  TranslationParams,
} from './types';

export type LoadedCatalogs = Partial<Record<Locale, PartialMessageCatalog>>;

export type CatalogLoader = (locale: Locale) => Promise<PartialMessageCatalog>;

/**
 * Statically bundled catalogs. Only English (`en`) is included in the initial
 * bundle; other locales are loaded on demand via `loadCatalog`.
 */
export const CATALOGS: LoadedCatalogs = {
  en,
};

const CATALOG_LOADERS: Record<Locale, () => Promise<PartialMessageCatalog>> = {
  en: () => Promise.resolve(en),
  es: () => import('./es').then((mod) => mod.es),
};

const catalogPromiseCache = new Map<Locale, Promise<PartialMessageCatalog>>();

/**
 * Dynamically load the message catalog for the given locale.
 * In-flight and resolved loads are cached per locale; rejected loads are
 * evicted so subsequent attempts can retry.
 */
export function loadCatalog(locale: Locale): Promise<PartialMessageCatalog> {
  if (locale === 'en') {
    return Promise.resolve(en);
  }

  const cached = catalogPromiseCache.get(locale);
  if (cached) {
    return cached;
  }

  const loader = CATALOG_LOADERS[locale];
  if (!loader) {
    return Promise.reject(new Error(`Unsupported locale: "${String(locale)}"`));
  }

  const promise = loader().catch((error: unknown) => {
    catalogPromiseCache.delete(locale);
    throw error;
  });

  catalogPromiseCache.set(locale, promise);
  return promise;
}

/** Reset the cached catalog load promises (intended for tests). */
export function resetCatalogLoaderCache(): void {
  catalogPromiseCache.clear();
}

const warnedMissingKeys = new Set<string>();

/** Reset the deduplication cache for missing-key warnings (intended for tests). */
export function resetMissingKeyWarnings(): void {
  warnedMissingKeys.clear();
}

function selectPluralForm(
  template: string,
  count: number,
  locale: Locale,
): string {
  const parts = template.split('|');
  if (parts.length < 2) return template;

  let rule: Intl.LDMLPluralRule;
  try {
    rule = new Intl.PluralRules(locale).select(count);
  } catch {
    rule = count === 1 ? 'one' : 'other';
  }

  return rule === 'one' ? parts[0] : parts[1];
}

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name)
      ? String(params[name])
      : match,
  );
}

/**
 * Translate a typed message key for the given locale.
 *
 * - Falls back to English when a key is missing in a non-English catalog.
 * - Logs a dev-only `console.warn` once per `(locale, key)` pair on fallback.
 * - Supports `{count}` plural selection (`singular|plural`) and `{var}` interpolation.
 */
export function translate(
  locale: Locale,
  key: MessageKey,
  params?: TranslationParams,
  catalogs: LoadedCatalogs = CATALOGS,
): string {
  const catalog = catalogs[locale];
  let template = catalog?.[key];

  if (template === undefined) {
    if (catalog && locale !== 'en' && import.meta.env.DEV) {
      const warnKey = `${locale}:${key}`;
      if (!warnedMissingKeys.has(warnKey)) {
        warnedMissingKeys.add(warnKey);
        // eslint-disable-next-line no-console
        console.warn(
          `[i18n] Missing translation for key "${key}" in locale "${locale}"; falling back to "en".`,
        );
      }
    }
    template = en[key];
  }

  if (params && typeof params.count === 'number' && template.includes('|')) {
    template = selectPluralForm(template, params.count, locale);
  }

  return interpolate(template, params);
}
