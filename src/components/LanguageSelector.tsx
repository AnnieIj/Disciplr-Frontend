import { useCallback } from 'react';
import {
  LOCALE_LABELS,
  SUPPORTED_LOCALES,
  useLocale,
  type Locale,
} from '../i18n';

export default function LanguageSelector() {
  const { locale, setLocale, preloadLocale, isLoadingLocale, t } = useLocale();

  const handlePreload = useCallback(() => {
    for (const code of SUPPORTED_LOCALES) {
      if (code !== locale) {
        preloadLocale(code);
      }
    }
  }, [locale, preloadLocale]);

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
      }}
    >
      <select
        aria-label={t('i18n.selectLanguage')}
        aria-busy={isLoadingLocale || undefined}
        value={locale}
        onChange={(e) => setLocale(e.target.value as Locale)}
        onMouseEnter={handlePreload}
        onFocus={handlePreload}
        style={{
          background: 'transparent',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          padding: '0.35rem 0.5rem',
          color: 'var(--text)',
          font: 'inherit',
          fontSize: '0.8125rem',
          cursor: 'pointer',
        }}
      >
        {SUPPORTED_LOCALES.map((code) => (
          <option key={code} value={code}>
            {LOCALE_LABELS[code]}
          </option>
        ))}
      </select>
      {isLoadingLocale && (
        <span
          role="status"
          aria-label="Loading language"
          style={{
            display: 'inline-block',
            width: '0.75rem',
            height: '0.75rem',
            border: '2px solid var(--border)',
            borderTopColor: 'var(--text)',
            borderRadius: '50%',
            animation: 'spin 0.7s linear infinite',
          }}
        />
      )}
    </span>
  );
}
