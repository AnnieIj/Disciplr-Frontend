/**
 * Service Worker registration and update detection.
 *
 * Rules:
 *  - Only registers in production builds (import.meta.env.PROD).
 *  - Registration failures are logged via logger and never block bootstrap.
 *  - When a new service worker is waiting, posts a SW_UPDATE_AVAILABLE
 *    message via the update-listener callback so the app can offer a reload.
 */

import { logger } from './logger';

type UpdateCallback = () => void;

let _updateCallback: UpdateCallback | null = null;

function notifyUpdate() {
  _updateCallback?.();
}

/**
 * Post SKIP_WAITING to the waiting service worker then reload.
 * Called by the UpdatePrompt component when the user accepts the update.
 */
export function applyUpdate(): void {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.getRegistration().then((registration) => {
    const waiting = registration?.waiting;
    if (waiting) {
      waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    // Reload once the new SW controls the page.
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      window.location.reload();
    }, { once: true });
    // Fallback: reload after a short delay if controllerchange does not fire.
    setTimeout(() => window.location.reload(), 1500);
  }).catch(() => window.location.reload());
}

/**
 * Register the service worker and wire up an update listener.
 * Pass a callback that will be called when a new version is waiting.
 * Safe to call multiple times — only the last callback is kept.
 */
export function registerServiceWorker(onUpdate?: UpdateCallback): void {
  if (!import.meta.env.PROD) return;
  if (!('serviceWorker' in navigator)) return;

  if (onUpdate) {
    _updateCallback = onUpdate;
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        // Check for an update that arrived while the page was loading.
        if (registration.waiting) {
          notifyUpdate();
        }

        // Listen for a new SW that installs while the page is open.
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              // A new version is ready but the old one still controls the page.
              notifyUpdate();
            }
          });
        });

        // Poll for updates every 60 seconds (optional, harmless).
        setInterval(() => {
          registration.update().catch(() => undefined);
        }, 60_000);
      })
      .catch((error) => {
        logger.error('[ServiceWorker] registration failed', error);
      });
  });
}
