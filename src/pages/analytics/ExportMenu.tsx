import { Download } from 'lucide-react'
import { useT } from '../../i18n'

export type ExportMenuProps = {
  onExportCsv: () => void
  onExportPdf: () => void
  onServerExport: () => void
  onCancelServerExport: () => void
  csvDisabled: boolean
  isExportLoading: boolean
  exportError: string | null
  serverExportDisabled: boolean
  serverExportPhase: 'idle' | 'queued' | 'running' | 'ready' | 'failed'
  serverExportProgress: number | null
  serverExportMessage: string | null
}

export function ExportMenu({
  onExportCsv,
  onExportPdf,
  onServerExport,
  onCancelServerExport,
  csvDisabled,
  isExportLoading,
  exportError,
  serverExportDisabled,
  serverExportPhase,
  serverExportProgress,
  serverExportMessage,
}: ExportMenuProps) {
  const t = useT()
  return (
    <>
      <button className="action-btn" onClick={onExportCsv} disabled={csvDisabled}>
        <Download size={14} /> {t('analytics.export.csv')}
      </button>
      <button className="action-btn" onClick={onExportPdf} disabled={isExportLoading}>
        <Download size={14} />{' '}
        {isExportLoading ? t('analytics.export.loading') : t('analytics.export.pdf')}
      </button>
      <button
        className="action-btn"
        onClick={onServerExport}
        disabled={serverExportDisabled}
      >
        <Download size={14} /> Full export (server)
      </button>
      {exportError && <div className="analytics-export-error">{exportError}</div>}
      {serverExportMessage && serverExportPhase !== 'idle' && (
        <div
          className={`analytics-server-export analytics-server-export--${serverExportPhase}`}
          role={serverExportPhase === 'failed' ? 'alert' : serverExportPhase === 'ready' ? undefined : 'status'}
          aria-live={serverExportPhase === 'failed' ? 'assertive' : serverExportPhase === 'ready' ? undefined : 'polite'}
        >
          <span>{serverExportMessage}</span>
          {serverExportProgress !== null && serverExportPhase === 'running' && (
            <progress
              className="analytics-server-export-progress"
              value={serverExportProgress}
              max={100}
              aria-label="Full export progress"
            />
          )}
          {(serverExportPhase === 'queued' || serverExportPhase === 'running') && (
            <button type="button" className="analytics-server-export-cancel" onClick={onCancelServerExport}>
              Cancel
            </button>
          )}
        </div>
      )}
    </>
  )
}
