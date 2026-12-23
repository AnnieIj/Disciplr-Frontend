import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { setFormatLocale } from '../utils/format';
import { en } from './en';
import {
  loadCatalog,
  translate,
  type CatalogLoader,
  type LoadedCatalogs,
} from './translate';
import {
  createCrossTabChannel,
  type CrossTabChannel,
  type CrossTabMessage,
} from '../utils/crossTab';
import {
  SUPPORTED_LOCALES,
  type Locale,
  type MessageKey,
  type PartialMessageCatalog,
  type TranslationParams,
} from './types';

export const LOCALE_STORAGE_KEY = 'disciplr-locale';

// In-memory fallback when localStorage is unavailable or throws.
let memoryLocale: Locale | null = null;

const warnedFailedLocales = new Set<Locale>();

/** Reset the deduplication cache for catalog load failure warnings (intended for tests). */
export function resetCatalogLoadWarnings(): void {
  warnedFailedLocales.clear();
}

function warnCatalogLoadFailure(locale: Locale, error: unknown): void {
  if (warnedFailedLocales.has(locale)) return;
  warnedFailedLocales.add(locale);
  // eslint-disable-next-line no-console
  console.warn(
    `[i18n] Failed to load message catalog for locale "${locale}"; falling back to "en".`,
    error,
  );
}

export function isSupportedLocale(value: unknown): value is Locale {
  return (
    typeof value === 'string' &&
    (SUPPORTED_LOCALES as readonly string[]).includes(value)
  );
}

function safeGetStoredLocale(): Locale | null {
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
      if (isSupportedLocale(stored)) return stored;
    }
  } catch {
    // Fall back to in-memory preference when storage is unavailable.
    return memoryLocale;
  }
  return memoryLocale;
}

function safeSetStoredLocale(locale: Locale): void {
  memoryLocale = locale;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    }
  } catch {
    // Storage unavailable (e.g. private mode / quota); keep in-memory fallback.
  }
}

// Start loading a persisted non-English locale before first render.
const persistedInitialLocale = safeGetStoredLocale();
if (persistedInitialLocale && persistedInitialLocale !== 'en') {
  void loadCatalog(persistedInitialLocale).catch(() => {
    // Failure will be handled and logged once by LocaleProvider.
  });
}

export type TranslateFn = (
  key: MessageKey,
  params?: TranslationParams,
) => string;

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  preloadLocale: (locale: Locale) => void;
  isLoadingLocale: boolean;
  t: TranslateFn;
}

const defaultTranslate: TranslateFn = (key, params) =>
  translate('en', key, params);

const DEFAULT_CONTEXT: LocaleContextValue = {
  locale: 'en',
  setLocale: () => {},
  preloadLocale: () => {},
  isLoadingLocale: false,
  t: defaultTranslate,
};

const LocaleContext = createContext<LocaleContextValue>(DEFAULT_CONTEXT);

export interface LocaleProviderProps {
  children: ReactNode;
  /** Optional initial locale override (useful in tests). */
  initialLocale?: Locale;
  /** Optional catalog overrides (useful in tests). */
  catalogs?: LoadedCatalogs;
  /** Optional catalog loader override (useful in tests). */
  catalogLoader?: CatalogLoader;
}

export function LocaleProvider({
  children,
  initialLocale,
  catalogs,
  catalogLoader = loadCatalog,
}: LocaleProviderProps) {
  const initialTargetRef = useRef<Locale | null>(null);
  if (initialTargetRef.current === null) {
    if (initialLocale && isSupportedLocale(initialLocale)) {
      initialTargetRef.current = initialLocale;
    } else {
      initialTargetRef.current = safeGetStoredLocale() ?? 'en';
    }
  }
  const initialTarget = initialTargetRef.current;

  const [loadedCatalogs, setLoadedCatalogs] = useState<LoadedCatalogs>(() => ({
    en,
    ...catalogs,
  }));
  const loadedCatalogsRef = useRef<LoadedCatalogs>(loadedCatalogs);
  loadedCatalogsRef.current = loadedCatalogs;

  const hasInitialCatalog = Boolean(loadedCatalogs[initialTarget]);

  const [locale, setLocaleState] = useState<Locale>(() =>
    hasInitialCatalog ? initialTarget : 'en',
  );
  const [isLoadingLocale, setIsLoadingLocale] = useState<boolean>(
    () => !hasInitialCatalog,
  );

  // Kick off loading a persisted/initial non-English locale before first render.
  const initialLoadPromiseRef = useRef<Promise<PartialMessageCatalog> | null>(
    null,
  );
  if (!hasInitialCatalog && initialLoadPromiseRef.current === null) {
    initialLoadPromiseRef.current = catalogLoader(initialTarget);
  }

  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);
  const loaderRef = useRef<CatalogLoader>(catalogLoader);
  loaderRef.current = catalogLoader;
  const channelRef = useRef<CrossTabChannel<CrossTabMessage> | null>(null);

  // Apply locale changes made in other tabs. The remote update never calls
  // setLocale, so it cannot publish again.
  useEffect(() => {
    const channel = createCrossTabChannel<CrossTabMessage>('locale');
    channelRef.current = channel;
    const unsubscribe = channel.subscribe((message) => {
      if (message.type !== 'locale:changed') return;
      if (!isSupportedLocale(message.locale)) return;
      const next = message.locale;
      memoryLocale = next;
      if (typeof document !== 'undefined') {
        document.documentElement.lang = next;
      }
      setFormatLocale(next);
      setLocaleState(next);
    });
    return () => {
      unsubscribe();
      channel.close();
      if (channelRef.current === channel) {
        channelRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Resolve the initial non-English catalog load once mounted.
  useEffect(() => {
    const pendingPromise = initialLoadPromiseRef.current;
    if (!pendingPromise) return;
    initialLoadPromiseRef.current = null;

    const requestId = requestIdRef.current;
    pendingPromise
      .then((catalog) => {
        if (!mountedRef.current) return;
        loadedCatalogsRef.current = {
          ...loadedCatalogsRef.current,
          [initialTarget]: catalog,
        };
        setLoadedCatalogs((prev) => ({ ...prev, [initialTarget]: catalog }));

        if (requestIdRef.current !== requestId) return;
        if (typeof document !== 'undefined') {
          document.documentElement.lang = initialTarget;
        }
        setFormatLocale(initialTarget);
        setLocaleState(initialTarget);
        setIsLoadingLocale(false);
      })
      .catch((error: unknown) => {
        if (!mountedRef.current) return;
        if (requestIdRef.current !== requestId) return;
        warnCatalogLoadFailure(initialTarget, error);
        setIsLoadingLocale(false);
      });
  }, [initialTarget]);

  // Sync <html lang="..."> and format.ts locale whenever the active loaded locale changes.
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
    setFormatLocale(locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    if (!isSupportedLocale(next)) return;
    safeSetStoredLocale(next);

    const requestId = ++requestIdRef.current;

    if (loadedCatalogsRef.current[next]) {
      setIsLoadingLocale(false);
      if (typeof document !== 'undefined') {
        document.documentElement.lang = next;
      }
      setFormatLocale(next);
      setLocaleState(next);
      return;
    }

    setIsLoadingLocale(true);
    loaderRef
      .current(next)
      .then((catalog) => {
        if (!mountedRef.current) return;
        loadedCatalogsRef.current = {
          ...loadedCatalogsRef.current,
          [next]: catalog,
        };
        setLoadedCatalogs((prev) => ({ ...prev, [next]: catalog }));

        if (requestIdRef.current !== requestId) return;
        if (typeof document !== 'undefined') {
          document.documentElement.lang = next;
        }
        setFormatLocale(next);
        setLocaleState(next);
        setIsLoadingLocale(false);
      })
      .catch((error: unknown) => {
        if (!mountedRef.current) return;
        if (requestIdRef.current !== requestId) return;
        warnCatalogLoadFailure(next, error);
        setIsLoadingLocale(false);
      });
  }, []);

  const preloadLocale = useCallback((next: Locale) => {
    if (!isSupportedLocale(next) || loadedCatalogsRef.current[next]) return;
    void loaderRef
      .current(next)
      .then((catalog) => {
        if (!mountedRef.current) return;
        loadedCatalogsRef.current = {
          ...loadedCatalogsRef.current,
          [next]: catalog,
        };
        setLoadedCatalogs((prev) => ({ ...prev, [next]: catalog }));
      })
      .catch(() => {
        // Ignore preload errors; selection will retry and log if needed.
      });
    channelRef.current?.publish({ type: 'locale:changed', locale: next });
  }, []);

  const t = useCallback<TranslateFn>(
    (key, params) => translate(locale, key, params, loadedCatalogs),
    [locale, loadedCatalogs],
  );

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, setLocale, preloadLocale, isLoadingLocale, t }),
    [locale, setLocale, preloadLocale, isLoadingLocale, t],
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

/** Access the current locale, setter, preload helper, loading state, and `t` function. */
export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}

/** Access the typed translation function `t(key, params?)`. */
export function useT(): TranslateFn {
  return useContext(LocaleContext).t;
}

/**
 * Safe translation hook for fallback UI (such as ErrorBoundary) that may
 * render when LocaleProvider is missing or has crashed. Defaults to English.
 */
export function useOptionalT(): TranslateFn {
  const ctx = useContext(LocaleContext);
  return ctx?.t ?? defaultTranslate;
}
