import { getCreateVaultDraftKey } from './createVaultDraft'
import { getVaultTemplatesKey } from './vaultTemplates'

const NOTIFICATION_PREFIX = 'disciplr:notifications:'
const NOTES_DRAFT_PREFIX = 'disciplr:validation-notes-draft:'
const COMMAND_PALETTE_RECENTS_KEY = 'disciplr:palette:recent:v1'

function storage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function removeKey(store: Storage, key: string | null | undefined) {
  if (!key) return
  try {
    store.removeItem(key)
  } catch {
    // best-effort
  }
}

function removeByPrefix(store: Storage, prefix: string) {
  try {
    const keys: string[] = []
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i)
      if (k && k.startsWith(prefix)) keys.push(k)
    }
    keys.forEach((k) => store.removeItem(k))
  } catch {
    // best-effort
  }
}

/**
 * Removes wallet-scoped local data for a specific address.
 * Safe to call with null/undefined (no-op for address-scoped keys).
 */
export function clearLocalWalletData(address: string | null | undefined): void {
  const store = storage()
  if (!store) return

  // Address-scoped keys
  removeKey(store, getCreateVaultDraftKey(address))
  removeKey(store, getVaultTemplatesKey(address))
  const normalized = typeof address === 'string' ? address.trim() : ''
  if (normalized) {
    removeKey(store, `${NOTIFICATION_PREFIX}${normalized}`)
  }

  // Wallet-scoped local data without address in key name
  removeByPrefix(store, NOTES_DRAFT_PREFIX)
  removeKey(store, COMMAND_PALETTE_RECENTS_KEY)
}
