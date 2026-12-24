import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import { WalletProvider } from './context/WalletContext'
import { AppConfigProvider } from './context/AppConfigContext'
import { ThemeProvider } from './context/ThemeContext'
import { LocaleProvider } from './i18n'
import Layout from './components/Layout'
import ErrorBoundary from './components/ErrorBoundary'
import RequireWallet from './components/RequireWallet'
import Skeleton from './components/Skeleton'
import Home from './pages/Home'
import Dashboard from './pages/Dashboard'
import CreateVault from './pages/CreateVault'
import VaultDetail from './pages/VaultDetail'
import VerifierDashboard from './pages/VerifierDashboard'
import PendingValidations from './pages/PendingValidations'
import ValidationDetail from './pages/ValidationDetail'
import ValidationHistory from './pages/ValidationHistory'
import HelpCenter from './pages/HelpCenter'
import NotFound from './pages/NotFound'
import Vaults from './pages/Vaults'
import Transactions from './pages/Transactions'
import Docs from './pages/Docs'
import { UpdatePrompt } from './components/UpdatePrompt'
import { useState, useEffect } from 'react'
import { registerServiceWorker } from './utils/serviceWorker'

const Analytics = lazy(() => import('./pages/Analytics'))
const Notification = lazy(() => import('./pages/Notification'))
const NotificationSettings = lazy(() => import('./pages/NotificationSettings'))
const PrivacySettings = lazy(() => import('./pages/PrivacySettings'))
const Webhooks = lazy(() => import('./pages/Webhooks'))
const ApiKeys = lazy(() => import('./pages/ApiKeys'))
const VaultTransactions = lazy(() => import('./pages/VaultTransactions'))
const HelpArticle = lazy(() => import('./pages/HelpArticle'))

// Test-only: throws during render so the visual suite can snapshot the ErrorBoundary.
function VisualCrash(): never {
  throw new Error('Visual regression test crash')
}

const PageFallback = <Skeleton className="w-full h-screen" />

/**
 * Route authorization invariant:
 * - Routes that mutate or expose wallet/org-scoped state MUST be wrapped in
 *   <RequireWallet /> so unauthenticated users cannot reach them.
 * - Routes that are read-only/public MUST NOT be wrapped, so they remain
 *   reachable without a connected wallet.
 * - Every protected route must render a deterministic fallback (never a
 *   blank screen) while authorization is being resolved.
 *
 * The helper below centralizes that contract so new routes cannot silently
 * bypass the guard by forgetting the wrapper.
 */
type ProtectedRouteProps = {
  children: ReactNode
  routeKey?: string
}

function ProtectedRoute({ children, routeKey }: ProtectedRouteProps) {
  return <RequireWallet key={routeKey}>{children}</RequireWallet>
}

/**
 * Lazy routes must be wrapped in Suspense with a deterministic fallback so
 * that a slow/failed chunk load cannot leave the app in an inconsistent
 * state (blank screen, stale route, or unhandled rejection).
 */
function LazyRoute({ children }: ProtectedRouteProps) {
  return <Suspense fallback={PageFallback}>{children}</Suspense>
}

/**
 * Route table invariants (regression coverage in src/App.test.tsx):
 * 1. Protected paths: /vaults/create, /verifier/queue,
 *    /verifier/queue/:vaultId, /organizations/:orgId/analytics. These require
 *    a connected wallet.
 * 2. Public paths: /, /dashboard, /vaults, /vaults/:id, /vaults/:id/transactions,
 *    /transactions, /verifier, /verifier/history, /help, /help/search.
 * 3. Lazy paths: /analytics, /organizations/:orgId/analytics, /notifications,
 *    /notifications/settings, /vaults/:id/transactions.
 * 4. Unknown paths fall through to NotFound (deterministic 404).
 * 5. Route order matters: more specific paths must be declared before
 *    wildcard/param routes that could shadow them.
 */
const PROTECTED_PATHS = [
  '/vaults/create',
  '/verifier/queue',
  '/verifier/queue/:vaultId',
  '/settings/privacy',
  '/settings/webhooks',
  '/settings/api-keys',
  '/organizations/:orgId/analytics',
] as const

// Wrap a route's page element in a per-route ErrorBoundary so that an
// unhandled render error is scoped to that page's slot in <main>. The header,
// nav, and mobile drawer (rendered by Layout outside of <main>) remain mounted
// and navigable when a single page crashes. Layout also provides a secondary
// ErrorBoundary around its <main> content as a backstop.
//
// React Router renders the matched element at the same tree position for every
// route, so this boundary instance survives navigation and would otherwise keep
// its error state forever. `resetKeys` is the current pathname: navigating to
// another route drops the error and renders the new page. The `section` variant
// keeps the fallback inside <main> instead of taking over the viewport.
export function RouteErrorBoundary({ children }: { children: ReactNode }) {
  const location = useLocation()
  return (
    <ErrorBoundary variant="section" resetKeys={[location.pathname]}>
      {children}
    </ErrorBoundary>
  )
}

export default function App() {
  const [swUpdateAvailable, setSwUpdateAvailable] = useState(false)

  // Register the service worker update listener once at the top of the tree.
  // This is idempotent — registerServiceWorker is a no-op in dev.
  useEffect(() => {
    registerServiceWorker(() => setSwUpdateAvailable(true))
  }, [])

  return (
    <LocaleProvider>
      <ThemeProvider>
      <WalletProvider>
        <AppConfigProvider>
          <BrowserRouter>
            <UpdatePrompt updateAvailable={swUpdateAvailable} />
            <Layout>
              <Routes>
                <Route path="/" element={<RouteErrorBoundary><Home /></RouteErrorBoundary>} />
                <Route path="/dashboard" element={<RouteErrorBoundary><Dashboard /></RouteErrorBoundary>} />
                <Route path="/vaults" element={<RouteErrorBoundary><Vaults /></RouteErrorBoundary>} />
                <Route path="/transactions" element={<RouteErrorBoundary><Transactions /></RouteErrorBoundary>} />
                <Route path="/docs" element={<RouteErrorBoundary><Docs /></RouteErrorBoundary>} />
                <Route path="/vaults/create" element={<RouteErrorBoundary><ProtectedRoute routeKey="/vaults/create"><CreateVault /></ProtectedRoute></RouteErrorBoundary>} />
                <Route
                  path="/vaults/:id/transactions"
                  element={
                    <RouteErrorBoundary>
                      <LazyRoute>
                        <VaultTransactions />
                      </LazyRoute>
                    </RouteErrorBoundary>
                  }
                />
                <Route path="/vaults/:id" element={<RouteErrorBoundary><VaultDetail /></RouteErrorBoundary>} />
                <Route path="/verifier" element={<RouteErrorBoundary><VerifierDashboard /></RouteErrorBoundary>} />
                <Route path="/verifier/queue" element={<RouteErrorBoundary><ProtectedRoute routeKey="/verifier/queue"><PendingValidations /></ProtectedRoute></RouteErrorBoundary>} />
                <Route path="/verifier/queue/:vaultId" element={<RouteErrorBoundary><ProtectedRoute routeKey="/verifier/queue/:vaultId"><ValidationDetail /></ProtectedRoute></RouteErrorBoundary>} />
                <Route path="/verifier/history" element={<RouteErrorBoundary><ValidationHistory /></RouteErrorBoundary>} />
                <Route path="/help" element={<RouteErrorBoundary><HelpCenter /></RouteErrorBoundary>} />
                <Route path="/help/search" element={<RouteErrorBoundary><HelpCenter /></RouteErrorBoundary>} />
                <Route
                  path="/help/articles/:slug"
                  element={
                    <RouteErrorBoundary>
                      <LazyRoute>
                        <HelpArticle />
                      </LazyRoute>
                    </RouteErrorBoundary>
                  }
                />
                <Route
                  path="/analytics"
                  element={
                    <RouteErrorBoundary>
                      <LazyRoute>
                        <Analytics />
                      </LazyRoute>
                    </RouteErrorBoundary>
                  }
                />
                <Route
                  path="/organizations/:orgId/analytics"
                  element={
                    <RouteErrorBoundary>
                      <LazyRoute>
                        <ProtectedRoute routeKey="/organizations/:orgId/analytics">
                          <Analytics />
                        </ProtectedRoute>
                      </LazyRoute>
                    </RouteErrorBoundary>
                  }
                />
                <Route
                  path="/notifications"
                  element={
                    <RouteErrorBoundary>
                      <LazyRoute>
                        <Notification />
                      </LazyRoute>
                    </RouteErrorBoundary>
                  }
                />
                <Route
                  path="/notifications/settings"
                  element={
                    <RouteErrorBoundary>
                      <LazyRoute>
                        <NotificationSettings />
                      </LazyRoute>
                    </RouteErrorBoundary>
                  }
                />
                <Route
                  path="/settings/privacy"
                  element={
                    <RouteErrorBoundary>
                      <ProtectedRoute routeKey="/settings/privacy">
                        <LazyRoute>
                          <PrivacySettings />
                        </LazyRoute>
                      </ProtectedRoute>
                    </RouteErrorBoundary>
                  }
                />
                <Route
                  path="/settings/webhooks"
                  element={
                    <RouteErrorBoundary>
                      <ProtectedRoute routeKey="/settings/webhooks">
                        <LazyRoute>
                          <Webhooks />
                        </LazyRoute>
                      </ProtectedRoute>
                    </RouteErrorBoundary>
                  }
                />
                <Route
                  path="/settings/api-keys"
                  element={
                    <RouteErrorBoundary>
                      <ProtectedRoute routeKey="/settings/api-keys">
                        <LazyRoute>
                          <ApiKeys />
                        </LazyRoute>
                      </ProtectedRoute>
                    </RouteErrorBoundary>
                  }
                />
                {import.meta.env.MODE === 'visual' && (
                  <Route path="/__visual__/crash" element={<RouteErrorBoundary><VisualCrash /></RouteErrorBoundary>} />
                )}
                <Route path="*" element={<RouteErrorBoundary><NotFound /></RouteErrorBoundary>} />
              </Routes>
            </Layout>
          </BrowserRouter>
        </AppConfigProvider>
      </WalletProvider>
    </ThemeProvider>
    </LocaleProvider>
  )
}

export { PROTECTED_PATHS }
export type { ProtectedRouteProps }
