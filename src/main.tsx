import { StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import App from './App'
import './tailwind.css'
import './styles/tokens.generated.css'
import './styles/semantic.css'
import './index.css'
import { reportWebVitals, type Metric } from './utils/reportWebVitals'
import { createVitalsSink } from './utils/vitalsSink'
import { logger as appLogger, configureLogger } from './utils/logger'
import { EnvConfigError, validateEnv } from './config/env'
import { registerServiceWorker } from './utils/serviceWorker'

configureLogger({
  level: import.meta.env.PROD ? 'error' : 'debug',
})
import { installGlobalErrorHandlers, installErrorReportingSink } from './utils/errorReporter'

/**
 * Entry point invariants:
 * 1. The #root element must exist and be an HTMLElement before React attaches.
 * 2. Mounting must happen at most once per document, even under concurrent calls.
 * 3. Web vitals reporting must never throw into the bootstrap path.
 * 4. Failures must be surfaced through a user-visible error without leaking sensitive data.
 */

export interface BootstrapOptions {
  /** Document to query for the root element. Defaults to the global document. */
  document?: Document
  /** Id of the root element. Defaults to 'root'. */
  rootId?: string
  /** Optional callback for web vitals. */
  onWebVital?: (value: unknown) => void
  /** Optional logger for diagnostics. */
  logger?: { info: (... args: unknown[]) => void; error: (... args: unknown[]) => void }
}

export const REPORT_WEB_VITALS_FAILURE_LOG = '[Web Vitals] reporting failed'

function isHtmlElement(value: unknown): value is HTMLElement {
  return typeof HTMLElement !== 'undefined' && value instanceof HTMLElement
}

function resolveRootElement(doc: Document, rootId: string): HTMLElement {
  if (typeof rootId !== 'string' || rootId.trim().length === 0) {
    throw new Error('Root element id must be a non-empty string')
  }

  const el = doc.getElementById(rootId)
  if (!el) {
    throw new Error(`Root element #${rootId} not found`)
  }
  if (!isHtmlElement(el)) {
    throw new Error(`Root element #${rootId} is not an HTMLElement`)
  }
  return el
}

function safeReportWebVitals(
  onWebVital: (value: unknown) => void,
  logger: { info: (... args: unknown[]) => void; error: (... args: unknown[]) => void },
): void {
  try {
    reportWebVitals((value) => {
      try {
        onWebVital(value)
      } catch (error) {
        // A consumer callback failure must not break the bootstrap path.
        logger.error(REPORT_WEB_VITALS_FAILURE_LOG, error)
      }
    })
  } catch (error) {
    // reportWebVitals itself failing must not crash the app.
    logger.error(REPORT_WEB_VITALS_FAILURE_LOG, error)
  }
}

/**
 * Default vitals handler: routes metrics to the opt-in vitals sink, which
 * logs via the dev-only logger and batches to VITE_VITALS_ENDPOINT when
 * configured. Production builds therefore emit no console output for vitals.
 */
function defaultVitalsHandler(
  logger: { info: (... args: unknown[]) => void; error: (... args: unknown[]) => void },
): (value: unknown) => void {
  try {
    const sink = createVitalsSink()
    return (value) => sink.onMetric(value as Metric)
  } catch (error) {
    logger.error(REPORT_WEB_VITALS_FAILURE_LOG, error)
    return () => {}
  }
}

function renderErrorUI(el: HTMLElement, message: string): void {
  el.setAttribute('role', 'alert')
  el.setAttribute('data-app-error', 'true')
  el.textContent = message
}

export function bootstrap(options: BootstrapOptions = {}): Root {
  const doc = options.document ?? document
  const rootId = options.rootId ?? 'root'
  const logger = options.logger ?? appLogger
  const onWebVital = options.onWebVital ?? defaultVitalsHandler(logger)

  // Resolve and validate the root element before any side effects.
  const rootEl = resolveRootElement(doc, rootId)

  // Fail fast on invalid environment configuration before mounting.
  try {
    validateEnv()
  } catch (error) {
    if (error instanceof EnvConfigError) {
      renderErrorUI(rootEl, error.message)
      logger.error('[Bootstrap] invalid environment configuration', error)
    }
    throw error
  }

  // Guard against concurrent double mounting on the same element.
  if (rootEl.getAttribute('data-app-mounted') === 'true') {
    throw new Error(`Root element #${rootId} is already mounted`)
  }
  rootEl.setAttribute('data-app-mounted', 'true')

  // Capture async failures that React error boundaries cannot see (unhandled
  // rejections, errors raised outside render). Installed before mounting so a
  // failure during the first render is still reported.
  try {
    installGlobalErrorHandlers()
  } catch (error) {
    // Global capture is best-effort; it must never prevent the app from mounting.
    logger.error('[Bootstrap] failed to install global error handlers', error)
  }

  try {
    installErrorReportingSink()
  } catch (error) {
    // Remote reporting is opt-in and best-effort.
    logger.error('[Bootstrap] failed to install error reporting sink', error)
  }

  safeReportWebVitals(onWebVital, logger)

  try {
    const root = createRoot(rootEl)
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    )

    // Register the service worker in production only. Failures are caught
    // inside registerServiceWorker and logged — they never block the app.
    try {
      registerServiceWorker()
    } catch (swError) {
      logger.error('[Bootstrap] service worker registration threw synchronously', swError)
    }

    return root
  } catch (error) {
    // Roll back mount marker so a retry can succeed, and surface a safe message.
    rootEl.removeAttribute('data-app-mounted')
    renderErrorUI(rootEl, 'Something went wrong while starting the app.')
    logger.error('[Bootstrap] failed to mount the application', error)
    throw error
  }
}

// Auto-bootstrap only in a browser environment with a document.
if (typeof document !== 'undefined') {
  bootstrap()
}
