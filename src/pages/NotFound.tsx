import { useMemo } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Text } from '../components/Text'
import { AlertCircle, Home, ArrowLeft } from 'lucide-react'
import { ROUTE_TITLES } from '../routes/titles'
import { suggestRoutes } from '../utils/suggestRoutes'
import { useT, type MessageKey } from '../i18n'

const ROUTE_TITLE_KEYS: Record<string, MessageKey> = {
  '/': 'nav.home',
  '/dashboard': 'nav.dashboard',
  '/vaults': 'nav.vaults',
  '/vaults/create': 'nav.createVault',
  '/transactions': 'nav.transactions',
  '/docs': 'nav.docs',
  '/verifier': 'nav.verifier',
  '/verifier/queue': 'notFound.route.verifierQueue',
  '/verifier/history': 'notFound.route.verifierHistory',
  '/help': 'nav.help',
  '/help/search': 'notFound.route.helpSearch',
  '/analytics': 'nav.analytics',
  '/notifications': 'notFound.route.notifications',
  '/notifications/settings': 'notFound.route.notificationSettings',
}

export default function NotFound() {
  const t = useT()
  const { pathname } = useLocation()
  const suggestions = useMemo(() => {
    const localizedRoutes = ROUTE_TITLES.map((route) => {
      const key = ROUTE_TITLE_KEYS[route.path]
      return { path: route.path, title: key ? t(key) : route.title }
    })
    return suggestRoutes(pathname, localizedRoutes)
  }, [pathname, t])

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 'calc(100vh - 200px)',
        padding: 'var(--spacing-8)',
        textAlign: 'center',
      }}
    >
      {/* Icon */}
      <div
        style={{
          marginBottom: 'var(--spacing-6)',
          padding: 'var(--spacing-6)',
          borderRadius: 'var(--radius-xl)',
          backgroundColor: 'var(--accent-transparent)',
        }}
      >
        <AlertCircle
          size={64}
          style={{
            color: 'var(--accent)',
          }}
        />
      </div>

      {/* 404 Heading */}
      <Text
        role="display"
        as="h1"
        style={{
          marginBottom: 'var(--spacing-4)',
          color: 'var(--text)',
        }}
      >
        404
      </Text>

      {/* Message */}
      <Text
        role="title"
        as="h2"
        style={{
          marginBottom: 'var(--spacing-3)',
          color: 'var(--text)',
        }}
      >
        {t('notFound.title')}
      </Text>

      <Text
        role="body"
        as="p"
        style={{
          marginBottom: 'var(--spacing-8)',
          color: 'var(--muted)',
          maxWidth: '480px',
        }}
      >
        {t('notFound.body')}
      </Text>

      {/* Closest known routes, derived from the requested path */}
      {suggestions.length > 0 && (
        <div style={{ marginBottom: 'var(--spacing-8)' }}>
          <Text
            role="caption"
            as="p"
            style={{
              marginBottom: 'var(--spacing-3)',
              color: 'var(--muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              fontWeight: 600,
            }}
          >
            {t('notFound.didYouMean')}
          </Text>
          <ul
            aria-label={t('notFound.suggestedPagesAria')}
            style={{
              listStyle: 'none',
              padding: 0,
              margin: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--spacing-2)',
            }}
          >
            {suggestions.map((suggestion) => (
              <li key={suggestion.path}>
                <Link
                  to={suggestion.path}
                  style={{
                    color: 'var(--accent)',
                    textDecoration: 'none',
                    fontSize: 'var(--font-size-body)',
                    fontWeight: 600,
                  }}
                >
                  {suggestion.title}
                </Link>
                <Text
                  role="caption"
                  as="span"
                  style={{
                    marginLeft: 'var(--spacing-2)',
                    color: 'var(--muted)',
                  }}
                >
                  {suggestion.path}
                </Text>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Action Buttons */}
      <div
        style={{
          display: 'flex',
          gap: 'var(--spacing-4)',
          flexWrap: 'wrap',
          justifyContent: 'center',
        }}
      >
        <Link
          to="/"
          className="notfound-action notfound-action--primary"
        >
          <Home size={18} />
          {t('notFound.goHome')}
        </Link>

        <button
          onClick={() => window.history.back()}
          className="notfound-action notfound-action--secondary"
        >
          <ArrowLeft size={18} />
          {t('notFound.goBack')}
        </button>
      </div>

      {/* Helpful Links */}
      <div
        style={{
          marginTop: 'var(--spacing-8)',
          paddingTop: 'var(--spacing-6)',
          borderTop: '1px solid var(--border)',
        }}
      >
        <Text
          role="caption"
          as="p"
          style={{
            marginBottom: 'var(--spacing-3)',
            color: 'var(--muted)',
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            fontWeight: 600,
          }}
        >
          {t('notFound.popularPages')}
        </Text>
        <div
          style={{
            display: 'flex',
            gap: 'var(--spacing-6)',
            flexWrap: 'wrap',
            justifyContent: 'center',
          }}
        >
          <Link
            to="/dashboard"
            style={{
              color: 'var(--accent)',
              textDecoration: 'none',
              fontSize: 'var(--font-size-body)',
            }}
          >
            {t('nav.dashboard')}
          </Link>
          <Link
            to="/vaults"
            style={{
              color: 'var(--accent)',
              textDecoration: 'none',
              fontSize: 'var(--font-size-body)',
            }}
          >
            {t('nav.vaults')}
          </Link>
          <Link
            to="/verifier"
            style={{
              color: 'var(--accent)',
              textDecoration: 'none',
              fontSize: 'var(--font-size-body)',
            }}
          >
            {t('nav.verifier')}
          </Link>
        </div>
      </div>
    </div>
  )
}
