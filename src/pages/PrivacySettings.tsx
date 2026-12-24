import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useT } from '../i18n'
import { useWallet } from '../context/WalletContext'
import { apiDeleteAccount, apiExportMyData, PrivacyApiError } from '../services/api'
import { clearLocalWalletData } from '../utils/localWalletData'
import { useToastStore } from '../Zustand/toastStore'

function truncateAddress(address: string): string {
  if (address.length <= 12) return address
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function getErrorMessage(err: unknown, fallback: string, rateLimited: (seconds: number) => string): string {
  if (err instanceof PrivacyApiError && err.status === 429) {
    const seconds = err.retryAfterSeconds ?? 60
    return rateLimited(seconds)
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}

export default function PrivacySettings() {
  const t = useT()
  const navigate = useNavigate()
  const { address, disconnect } = useWallet()
  const pushToast = useToastStore((s) => s.push)
  const [exporting, setExporting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirm, setConfirm] = useState('')

  const truncated = useMemo(() => truncateAddress(address ?? ''), [address])
  const canDelete = Boolean(address) && confirm === truncated && !deleting

  const onExport = async () => {
    if (!address || exporting) return
    setExporting(true)
    try {
      const data = await apiExportMyData(address)
      const date = new Date().toISOString().slice(0, 10)
      downloadJson(`disciplr-export-${date}.json`, data)
      pushToast({ message: t('privacy.download.success'), variant: 'success' })
    } catch (err) {
      pushToast({
        message: getErrorMessage(err, t('privacy.download.error'), (seconds) => t('privacy.rateLimited', { seconds })),
        variant: 'error',
      })
    } finally {
      setExporting(false)
    }
  }

  const onDelete = async () => {
    if (!address || !canDelete) return
    setDeleting(true)
    try {
      await apiDeleteAccount(address)
      clearLocalWalletData(address)
      disconnect()
      pushToast({ message: t('privacy.delete.success'), variant: 'success' })
      navigate('/')
    } catch (err) {
      pushToast({
        message: getErrorMessage(err, t('privacy.delete.error'), (seconds) => t('privacy.rateLimited', { seconds })),
        variant: 'error',
      })
    } finally {
      setDeleting(false)
    }
  }

  const onClearLocal = () => {
    if (!address) return
    clearLocalWalletData(address)
    pushToast({ message: t('privacy.clearLocal.success'), variant: 'success' })
  }

  if (!address) {
    return (
      <div className="page-container" style={{ maxWidth: 760, margin: '0 auto', padding: '2rem 1rem' }}>
        <h1>{t('privacy.title')}</h1>
        <p>{t('privacy.noWallet')}</p>
      </div>
    )
  }

  return (
    <div className="page-container" style={{ maxWidth: 760, margin: '0 auto', padding: '2rem 1rem' }}>
      <h1 style={{ marginBottom: '0.5rem' }}>{t('privacy.title')}</h1>
      <p style={{ marginBottom: '1.5rem', color: 'var(--text-secondary, #666)' }}>{t('privacy.subtitle')}</p>

      <section style={{ border: '1px solid var(--border, #ddd)', borderRadius: 12, padding: '1.25rem', marginBottom: '1rem', background: 'var(--surface, #fff)' }}>
        <h2 style={{ marginTop: 0 }}>{t('privacy.download.title')}</h2>
        <p>{t('privacy.download.body')}</p>
        <button type="button" onClick={onExport} disabled={exporting} className="btn-primary">
          {exporting ? t('privacy.download.loading') : t('privacy.download.action')}
        </button>
      </section>

      <section style={{ border: '1px solid var(--border, #ddd)', borderRadius: 12, padding: '1.25rem', marginBottom: '1rem', background: 'var(--surface, #fff)' }}>
        <h2 style={{ marginTop: 0 }}>{t('privacy.clearLocal.title')}</h2>
        <p>{t('privacy.clearLocal.body')}</p>
        <button type="button" onClick={onClearLocal} className="btn-secondary">
          {t('privacy.clearLocal.action')}
        </button>
      </section>

      <section style={{ border: '1px solid var(--danger, #d14343)', borderRadius: 12, padding: '1.25rem', background: 'var(--surface, #fff)' }}>
        <h2 style={{ marginTop: 0, color: 'var(--danger, #d14343)' }}>{t('privacy.delete.title')}</h2>
        <p>{t('privacy.delete.body')}</p>
        <label style={{ display: 'block', marginBottom: '0.75rem' }}>
          <span style={{ display: 'block', marginBottom: '0.35rem' }}>{t('privacy.delete.confirmLabel', { address: truncated })}</span>
          <input
            type="text"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder={t('privacy.delete.confirmPlaceholder')}
            aria-label={t('privacy.delete.confirmLabel', { address: truncated })}
            style={{ width: '100%', maxWidth: 360, padding: '0.6rem 0.75rem', borderRadius: 8, border: '1px solid var(--border, #ccc)' }}
          />
        </label>
        <button type="button" onClick={onDelete} disabled={!canDelete} className="btn-danger" style={{ background: 'var(--danger, #d14343)', color: 'var(--danger-fg)', border: 'none', padding: '0.7rem 1rem', borderRadius: 8, opacity: canDelete ? 1 : 0.6 }}>
          {deleting ? t('privacy.delete.loading') : t('privacy.delete.action')}
        </button>
      </section>
    </div>
  )
}
