import { createContext, useContext, useEffect, useMemo, useState, useCallback, ReactNode } from 'react';
import { logger } from '../utils/logger';

// In-memory fallback when localStorage fails
let memoryPreference: UserPreference | null = null;

function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? null;
  } catch {
    // fallback to in-memory preference when storage is unavailable
    return memoryPreference;
  }
}

function safeSetItem(key: string, value: UserPreference): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // persist in-memory when storage is unavailable; value is already
    // typed as UserPreference so no cast is required here.
    memoryPreference = value;
  }
}


type Theme = 'light' | 'dark';
type UserPreference = Theme | 'system';

interface ThemeContextType {
  /** The resolved concrete theme applied to data-theme ('light' | 'dark') */
  theme: Theme;
  /** The user's stored preference ('light' | 'dark' | 'system') */
  preference: UserPreference;
  /** Cycle through light → dark → system → light */
  toggleTheme: () => void;
  /** Set a specific user preference */
  setTheme: (preference: UserPreference) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const THEME_STORAGE_KEY = 'disciplr-theme';

const NEXT_PREFERENCE: Record<UserPreference, UserPreference> = {
  light: 'dark',
  dark: 'system',
  system: 'light',
};

function getSystemTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    // MatchMedia unavailable (e.g. jsdom without mock) — default to light
    return 'light';
  }
}

function isValidPreference(value: unknown): value is UserPreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

function getStoredPreference(): UserPreference | null {
  if (typeof window === 'undefined') return null;
  const stored = safeGetItem(THEME_STORAGE_KEY);
  if (isValidPreference(stored)) return stored;
  return null;
}

function resolveTheme(preference: UserPreference): Theme {
  if (preference === 'system') return getSystemTheme();
  return preference;
}

const THEME_COLORS: Record<Theme, string> = {
  light: '#F9FAFB',
  dark: '#111827',
};

function updateThemeColorMeta(theme: Theme): void {
  if (typeof document === 'undefined') return;
  // Look for a theme-color meta tag without a media attribute, or create one if absent
  let meta = document.querySelector('meta[name="theme-color"]:not([media])') as HTMLMetaElement | null;
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', THEME_COLORS[theme]);
}

function withTransitionDisabled(action: () => void): void {
  if (typeof document === 'undefined') {
    action();
    return;
  }
  const root = document.documentElement;
  root.classList.add('theme-changing');
  action();
  // Force reflow/two animation frames before removing class so transition is suppressed
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      root.classList.remove('theme-changing');
    });
  });
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<UserPreference>(() => {
    const stored = getStoredPreference();
    if (stored) return stored;
    if (typeof document !== 'undefined') {
      const initialDataTheme = document.documentElement.dataset.theme;
      if (isValidPreference(initialDataTheme)) {
        return initialDataTheme;
      }
    }
    // Default to system when no stored preference exists
    return 'system';
  });

  const [systemTheme, setSystemTheme] = useState<Theme>(getSystemTheme);

  const theme = useMemo(
    () => preference === 'system' ? systemTheme : preference,
    [preference, systemTheme],
  );

  // Apply data-theme, style.colorScheme, and theme-color meta whenever theme changes
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme;
    updateThemeColorMeta(theme);
  }, [theme]);

  // Cross-tab synchronization via storage event
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      if (event.newValue === null) {
        withTransitionDisabled(() => {
          setPreferenceState('system');
        });
      } else if (isValidPreference(event.newValue)) {
        const nextPref = event.newValue;
        withTransitionDisabled(() => {
          setPreferenceState(nextPref);
        });
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Listen for OS preference changes when in system mode
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (preference === 'system') {
        setSystemTheme(getSystemTheme());
      }
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [preference]);

  const toggleTheme = useCallback(() => {
    withTransitionDisabled(() => {
      setPreferenceState((prev) => {
        const next = NEXT_PREFERENCE[prev];
        safeSetItem(THEME_STORAGE_KEY, next);
        return next;
      });
    });
  }, []);

  // Validate input at the boundary: ignore invalid preferences rather than
  // corrupting state or persisting an unsafe value. This keeps the public
  // interface stable while enforcing the invariant that only light/dark/system
  // can ever reach state or storage.
  const setTheme = useCallback((newPreference: UserPreference) => {
    if (!isValidPreference(newPreference)) {
      logger.warn('useTheme.setTheme ignored an invalid theme preference');
      return;
    }
    withTransitionDisabled(() => {
      setPreferenceState(newPreference);
      safeSetItem(THEME_STORAGE_KEY, newPreference);
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, preference, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOptionalTheme(): ThemeContextType | undefined {
  return useContext(ThemeContext);
}
