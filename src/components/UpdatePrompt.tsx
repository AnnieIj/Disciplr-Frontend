/**
 * UpdatePrompt — shown when a new service worker version is waiting.
 *
 * Uses useToastStore to push a persistent "Update available" toast with a
 * "Reload" action that calls applyUpdate() to skip-waiting and reload.
 * The toast is pushed at most once per page load (idempotency key).
 */

import { useEffect, useRef } from 'react';
import { useToastStore } from '../Zustand/toastStore';
import { applyUpdate } from '../utils/serviceWorker';

const UPDATE_TOAST_KEY = 'sw-update-available';

interface UpdatePromptProps {
  /** Set to true when a new service worker version is waiting. */
  updateAvailable: boolean;
}

export function UpdatePrompt({ updateAvailable }: UpdatePromptProps) {
  const push = useToastStore((state) => state.push);
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!updateAvailable || pushedRef.current) return;
    pushedRef.current = true;
    try {
      push({
        message: 'A new version is available.',
        variant: 'info',
        // No auto-dismiss — user must act.
        durationMs: 0,
        idempotencyKey: UPDATE_TOAST_KEY,
        action: {
          label: 'Reload',
          onAction: applyUpdate,
        },
      });
    } catch {
      // If the idempotency key was already used this session, ignore.
    }
  }, [updateAvailable, push]);

  return null;
}
