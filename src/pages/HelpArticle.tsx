import { useState, useRef, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { getArticleBySlug } from '../help/articles'
import { SafeMarkdown, HeadingEntry } from '../help/components/SafeMarkdown'
import { useLocale, type MessageKey, type TranslateFn } from '../i18n'
import NotFound from './NotFound'

const EN_ONLY_DISMISSED_KEY = 'disciplr-help-en-only-dismissed'

const CATEGORY_LABEL_KEYS: Record<string, MessageKey> = {
  vaults: 'help.category.vaults',
  wallets: 'help.category.wallets',
  verifier: 'help.category.verifier',
}

function getCategoryLabel(category: string, t: TranslateFn): string {
  const key = CATEGORY_LABEL_KEYS[category.toLowerCase()]
  return key ? t(key) : category
}

function formatUpdatedDate(dateStr: string, locale: string): string {
  const parsed = new Date(dateStr)
  if (Number.isNaN(parsed.getTime())) return dateStr
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(parsed)
  } catch {
    return dateStr
  }
}

function usePrefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export default function HelpArticle() {
  const { locale, t } = useLocale()
  const { slug } = useParams<{ slug: string }>()
  const article = slug ? getArticleBySlug(slug) : undefined
  const [feedbackGiven, setFeedbackGiven] = useState<'yes' | 'no' | null>(null)
  const [headings, setHeadings] = useState<HeadingEntry[]>([])
  const [noteDismissed, setNoteDismissed] = useState(() => {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(EN_ONLY_DISMISSED_KEY) === '1'
    } catch {
      return false
    }
  })
  const prefersReducedMotion = usePrefersReducedMotion()
  const headingsRef = useRef<HeadingEntry[]>([])

  const dismissNote = () => {
    setNoteDismissed(true)
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(EN_ONLY_DISMISSED_KEY, '1')
      }
    } catch {
      // ignore storage errors
    }
  }

  const handleHeadings = useCallback((h: HeadingEntry[]) => {
    // Only update state if the headings actually changed (avoid infinite loops).
    const next = JSON.stringify(h)
    const prev = JSON.stringify(headingsRef.current)
    if (next !== prev) {
      headingsRef.current = h
      setHeadings(h)
    }
  }, [])

  if (!article) {
    return <NotFound />
  }

  const relatedArticles = article.related
    .map((rSlug) => getArticleBySlug(rSlug))
    .filter((a): a is NonNullable<typeof a> => Boolean(a))

  // Only show the TOC when there are two or more ## headings.
  const h2Headings = headings.filter((h) => h.level === 2)
  const showToc = h2Headings.length >= 2

  const handleTocClick = (id: string) => {
    const el = document.getElementById(id)
    if (!el) return
    el.scrollIntoView?.({ behavior: prefersReducedMotion ? 'auto' : 'smooth' })
    el.focus({ preventScroll: true })
  }

  return (
    <div style={{ display: 'grid', gap: '2rem', maxWidth: '860px', margin: '0 auto', width: '100%' }}>
      {/* Breadcrumb */}
      <nav aria-label={t('help.article.breadcrumbAria')} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
        <Link to="/help" style={{ color: 'var(--muted)', textDecoration: 'none' }}>
          {t('help.eyebrow')}
        </Link>
        <span style={{ color: 'var(--muted)' }}>/</span>
        <Link
          to={`/help/search?q=${encodeURIComponent(article.category.toLowerCase())}`}
          style={{ color: 'var(--muted)', textDecoration: 'none' }}
        >
          {getCategoryLabel(article.category, t)}
        </Link>
        <span style={{ color: 'var(--muted)' }}>/</span>
        <span style={{ color: 'var(--text)', fontWeight: 600 }}>{article.title}</span>
      </nav>

      {/* English-only notice for non-English locales */}
      {locale !== 'en' && !noteDismissed && (
        <div
          role="note"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            padding: '0.75rem 1rem',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            background: 'var(--surface)',
            color: 'var(--muted)',
            fontSize: '0.875rem',
          }}
        >
          <span>{t('help.article.englishOnly')}</span>
          <button
            type="button"
            onClick={dismissNote}
            aria-label={t('help.article.dismissNote')}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--muted)',
              cursor: 'pointer',
              fontWeight: 700,
              padding: '0.1rem 0.35rem',
            }}
          >
            ×
          </button>
        </div>
      )}

      {/* Article Header & Body */}
      <article
        style={{
          padding: '2rem',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          background: 'var(--surface)',
          display: 'grid',
          gap: '1.25rem',
        }}
      >
        <header style={{ display: 'grid', gap: '0.5rem', borderBottom: '1px solid var(--border)', paddingBottom: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <span
              style={{
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: 'var(--accent)',
                fontSize: '0.75rem',
                fontWeight: 700,
              }}
            >
              {getCategoryLabel(article.category, t)}
            </span>
            <span style={{ color: 'var(--muted)', fontSize: '0.8rem' }}>
              {t('help.article.updated', { date: formatUpdatedDate(article.updatedAt, locale) })}
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: '2rem', color: 'var(--text)' }}>{article.title}</h1>
          <p style={{ margin: 0, color: 'var(--muted)', fontSize: '1.05rem', lineHeight: 1.5 }}>{article.summary}</p>
        </header>

        {/* Table of Contents — shown only when there are >= 2 ## headings */}
        {showToc && (
          <nav
            aria-label={t('help.article.tocHeading')}
            style={{
              padding: '1rem 1.25rem',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              background: 'var(--bg)',
              display: 'grid',
              gap: '0.5rem',
            }}
          >
            <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              {t('help.article.tocHeading')}
            </span>
            <ol style={{ margin: 0, paddingLeft: '1.25rem', display: 'grid', gap: '0.3rem' }}>
              {h2Headings.map((h) => (
                <li key={h.id}>
                  <a
                    href={`#${h.id}`}
                    onClick={(e) => {
                      e.preventDefault()
                      handleTocClick(h.id)
                    }}
                    style={{ color: 'var(--accent)', textDecoration: 'none', fontSize: '0.9rem' }}
                  >
                    {h.text}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}

        <div style={{ color: 'var(--text)', fontSize: '1rem' }}>
          <SafeMarkdown content={article.body} onHeadings={handleHeadings} />
        </div>

        {/* Was this helpful? Section */}
        <div
          style={{
            marginTop: '1.5rem',
            paddingTop: '1.5rem',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <span style={{ fontWeight: 600, color: 'var(--text)' }}>{t('help.article.helpfulQuestion')}</span>
          {feedbackGiven ? (
            <span style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
              {t('help.article.feedbackThanks')}
            </span>
          ) : (
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => setFeedbackGiven('yes')}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: 'var(--radius)',
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                {t('help.article.helpfulYes')}
              </button>
              <button
                type="button"
                onClick={() => setFeedbackGiven('no')}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: 'var(--radius)',
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                {t('help.article.helpfulNo')}
              </button>
            </div>
          )}
        </div>
      </article>

      {/* Related Articles */}
      {relatedArticles.length > 0 && (
        <section style={{ display: 'grid', gap: '1rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{t('help.article.relatedHeading')}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
            {relatedArticles.map((rel) => (
              <div
                key={rel.slug}
                style={{
                  padding: '1.25rem',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)',
                  background: 'var(--surface)',
                  display: 'grid',
                  gap: '0.5rem',
                }}
              >
                <span style={{ color: 'var(--accent)', fontWeight: 700, fontSize: '0.75rem' }}>{getCategoryLabel(rel.category, t)}</span>
                <Link
                  to={`/help/articles/${rel.slug}`}
                  style={{
                    color: 'var(--text)',
                    textDecoration: 'none',
                    fontWeight: 700,
                    fontSize: '0.95rem',
                  }}
                >
                  {rel.title}
                </Link>
                <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.85rem', lineHeight: 1.4 }}>{rel.summary}</p>
                <Link
                  to={`/help/articles/${rel.slug}`}
                  style={{ color: 'var(--accent)', textDecoration: 'none', fontWeight: 700, fontSize: '0.85rem', marginTop: '0.25rem' }}
                >
                  {t('help.openArticleArrow')}
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Back to Help Center */}
      <div style={{ paddingBottom: '2rem' }}>
        <Link to="/help" style={{ color: 'var(--accent)', textDecoration: 'none', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
          {t('help.article.backToHelp')}
        </Link>
      </div>
    </div>
  )
}
