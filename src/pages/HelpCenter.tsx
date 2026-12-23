import { type FormEvent, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { articles } from '../help/articles'
import { searchArticles } from '../help/search'
import { HighlightText } from '../help/components/HighlightText'
import { useT, type MessageKey, type TranslateFn } from '../i18n'

const categories: {
  queryKey: string
  labelKey: MessageKey
  descriptionKey: MessageKey
}[] = [
  {
    queryKey: 'vaults',
    labelKey: 'help.category.vaults',
    descriptionKey: 'help.category.vaults.description',
  },
  {
    queryKey: 'wallets',
    labelKey: 'help.category.wallets',
    descriptionKey: 'help.category.wallets.description',
  },
  {
    queryKey: 'verifier',
    labelKey: 'help.category.verifier',
    descriptionKey: 'help.category.verifier.description',
  },
]

const CATEGORY_LABEL_KEYS: Record<string, MessageKey> = {
  vaults: 'help.category.vaults',
  wallets: 'help.category.wallets',
  verifier: 'help.category.verifier',
}

function getCategoryLabel(category: string, t: TranslateFn): string {
  const key = CATEGORY_LABEL_KEYS[category.toLowerCase()]
  return key ? t(key) : category
}

const supportOptions: {
  titleKey: MessageKey
  detail?: string
  detailKey?: MessageKey
  statusKey?: MessageKey
  href?: string
}[] = [
  {
    titleKey: 'help.support.liveChat.title',
    detailKey: 'help.support.liveChat.detail',
    statusKey: 'help.support.liveChat.status',
  },
  {
    titleKey: 'help.support.email.title',
    detail: 'support@disciplr.app',
    href: 'mailto:support@disciplr.app',
  },
  {
    titleKey: 'help.support.community.title',
    detailKey: 'help.support.community.detail',
    href: 'https://discord.gg/disciplr',
  },
]

export default function HelpCenter() {
  const t = useT()
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const query = searchParams.get('q')?.trim() ?? ''
  const [draftQuery, setDraftQuery] = useState(query)

  useEffect(() => {
    setDraftQuery(query)
  }, [query])

  const searchResults = useMemo(() => {
    return searchArticles(articles, query)
  }, [query])

  const featuredArticles = articles.slice(0, 3)
  const searchResultsCount = searchResults.length

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextQuery = draftQuery.trim()

    if (location.pathname === '/help/search') {
      if (nextQuery) {
        setSearchParams({ q: nextQuery })
      } else {
        navigate('/help')
      }
    } else {
      if (nextQuery) {
        navigate(`/help/search?q=${encodeURIComponent(nextQuery)}`)
      } else {
        navigate('/help')
      }
    }
  }

  return (
    <div style={{ display: 'grid', gap: '1.5rem' }}>
      <section style={{ padding: '1.5rem', border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--surface)' }}>
        <div style={{ display: 'grid', gap: '1rem' }}>
          <div>
            <div style={{ textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted)', fontSize: '0.75rem', fontWeight: 700 }}>
              {t('help.eyebrow')}
            </div>
            <h1 style={{ margin: '0.35rem 0 0.45rem', fontSize: '1.9rem' }}>{t('help.title')}</h1>
            <p style={{ margin: 0, color: 'var(--muted)', maxWidth: '760px' }}>
              {t('help.subtitle')}
            </p>
          </div>

          <form onSubmit={submitSearch} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <input
              type="search"
              value={draftQuery}
              onChange={(event) => setDraftQuery(event.target.value)}
              placeholder={t('help.search.placeholder')}
              aria-label={t('help.search.ariaLabel')}
              style={{
                flex: '1 1 260px',
                minWidth: 0,
                padding: '0.75rem 0.9rem',
                borderRadius: 'var(--radius)',
                border: '1px solid var(--border)',
                background: 'var(--bg)',
                color: 'var(--text)',
              }}
            />
            <button
              type="submit"
              style={{
                padding: '0.75rem 1rem',
                borderRadius: 'var(--radius)',
                border: 'none',
                background: 'var(--accent)',
                color: 'var(--accent-fg)',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {t('help.search.submit')}
            </button>
          </form>
        </div>
      </section>

      {/* Categories section */}
      <section style={{ display: 'grid', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>{t('help.categories.heading')}</h2>
          <Link to="/help/search?q=vault" style={{ color: 'var(--accent)', textDecoration: 'none', fontWeight: 700 }}>
            {t('help.categories.openSearch')}
          </Link>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
          {categories.map((category) => (
            <Link
              key={category.queryKey}
              to={`/help/search?q=${encodeURIComponent(category.queryKey)}`}
              style={{
                padding: '1rem',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                background: 'var(--surface)',
                textDecoration: 'none',
                color: 'inherit',
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: '0.35rem' }}>{t(category.labelKey)}</div>
              <div style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>{t(category.descriptionKey)}</div>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Articles section */}
      <section style={{ display: 'grid', gap: '1rem' }}>
        <h2 style={{ margin: 0 }}>{t('help.featured.heading')}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
          {featuredArticles.map((article) => (
            <article
              key={article.slug}
              style={{
                padding: '1rem',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                background: 'var(--surface)',
                display: 'grid',
                gap: '0.6rem',
              }}
            >
              <div style={{ color: 'var(--accent)', fontWeight: 700, fontSize: '0.8rem' }}>{getCategoryLabel(article.category, t)}</div>
              <div style={{ fontWeight: 700 }}>{article.title}</div>
              <div style={{ color: 'var(--muted)', fontSize: '0.88rem' }}>{article.summary}</div>
              <Link to={`/help/articles/${article.slug}`} style={{ color: 'var(--accent)', textDecoration: 'none', fontWeight: 700 }}>
                {t('help.openArticle')}
              </Link>
            </article>
          ))}
        </div>
      </section>

      {/* Search results or empty state when query is present */}
      {query ? (
        <section style={{ display: 'grid', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0 }} aria-live="polite">
              {t('help.search.resultsCount', { count: searchResultsCount, query })}
            </h2>
            <Link to="/help" style={{ color: 'var(--accent)', textDecoration: 'none', fontWeight: 700 }}>
              {t('help.search.backHome')}
            </Link>
          </div>

          {searchResultsCount === 0 ? (
            <div
              style={{
                padding: '2rem',
                border: '1px dashed var(--border)',
                borderRadius: 'var(--radius)',
                background: 'var(--surface)',
                display: 'grid',
                gap: '1rem',
                textAlign: 'center',
                justifyItems: 'center',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>{t('help.search.emptyTitle', { query })}</div>
              <p style={{ margin: 0, color: 'var(--muted)', maxWidth: '500px' }}>
                {t('help.search.emptyBody')}
              </p>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center', marginTop: '0.5rem' }}>
                {categories.map((cat) => (
                  <Link
                    key={cat.queryKey}
                    to={`/help/search?q=${encodeURIComponent(cat.queryKey)}`}
                    style={{
                      padding: '0.4rem 0.85rem',
                      borderRadius: 'var(--radius)',
                      border: '1px solid var(--border)',
                      background: 'var(--bg)',
                      color: 'var(--accent)',
                      textDecoration: 'none',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                    }}
                  >
                    {t(cat.labelKey)}
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '1rem' }}>
              {searchResults.map(({ article }) => (
                <article
                  key={article.slug}
                  style={{
                    padding: '1.25rem',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius)',
                    background: 'var(--surface)',
                    display: 'grid',
                    gap: '0.4rem',
                  }}
                >
                  <div style={{ color: 'var(--accent)', fontWeight: 700, fontSize: '0.8rem' }}>{getCategoryLabel(article.category, t)}</div>
                  <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>
                    <HighlightText text={article.title} query={query} />
                  </div>
                  <div style={{ color: 'var(--muted)', fontSize: '0.88rem' }}>
                    <HighlightText text={article.summary} query={query} />
                  </div>
                  <div style={{ marginTop: '0.35rem' }}>
                    <Link to={`/help/articles/${article.slug}`} style={{ color: 'var(--accent)', textDecoration: 'none', fontWeight: 700 }}>
                      {t('help.openArticle')}
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* Support section */}
      <section style={{ display: 'grid', gap: '1rem' }}>
        <h2 style={{ margin: 0 }}>{t('help.support.heading')}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
          {supportOptions.map((support) => (
            <div
              key={support.titleKey}
              style={{
                padding: '1rem',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                background: 'var(--surface)',
                display: 'grid',
                gap: '0.3rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <span style={{ fontWeight: 700 }}>{t(support.titleKey)}</span>
                {support.statusKey && (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      padding: '0.1rem 0.4rem',
                      borderRadius: 'var(--radius-sm, 4px)',
                      background: 'var(--bg)',
                      border: '1px solid var(--border)',
                      color: 'var(--muted)',
                    }}
                  >
                    {t(support.statusKey)}
                  </span>
                )}
              </div>
              {support.href ? (
                <a
                  href={support.href}
                  style={{ color: 'var(--accent)', textDecoration: 'none', fontSize: '0.88rem', wordBreak: 'break-all' }}
                >
                  {support.detailKey ? t(support.detailKey) : support.detail}
                </a>
              ) : (
                <div style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
                  {support.detailKey ? t(support.detailKey) : support.detail}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
