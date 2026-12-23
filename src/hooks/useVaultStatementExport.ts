import { useCallback, useRef, useState } from 'react'
import type { WalletNetwork } from '../context/WalletContext'
import type { Vault } from '../types/vault'
import { logger } from '../utils/logger'
import {
  buildVaultStatement,
  loadJsPdf,
  type JsPdfConstructor,
  type PdfDocument,
} from '../utils/pdf'

export const VAULT_STATEMENT_EXPORT_ERROR =
  'Failed to generate the vault statement PDF. Please try again.'

export interface UseVaultStatementExportResult {
  exportStatement: () => Promise<void>
  isExportLoading: boolean
  exportError: string | null
}

/**
 * Downloads a printable vault statement. jsPDF is loaded lazily inside
 * `exportStatement`, so the vendor-jspdf chunk never enters the VaultDetail
 * bundle until the user requests a statement.
 */
export function useVaultStatementExport(
  vault: Vault,
  network: WalletNetwork | null = null,
): UseVaultStatementExportResult {
  const jsPDFRef = useRef<JsPdfConstructor | null>(null)
  const exportInFlight = useRef(false)
  const [isExportLoading, setIsExportLoading] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const exportStatement = useCallback(async () => {
    if (exportInFlight.current) return
    exportInFlight.current = true
    setExportError(null)
    setIsExportLoading(true)
    try {
      jsPDFRef.current = await loadJsPdf(jsPDFRef.current)
      const JsPDF = jsPDFRef.current
      const doc: PdfDocument = new JsPDF({ unit: 'mm', format: 'a4' })
      buildVaultStatement(doc, vault, vault.transactions, { network })
      doc.save(`disciplr-vault-${vault.id}-statement.pdf`)
    } catch (err) {
      // Never log the vault object itself: it contains wallet addresses and terms.
      const message = err instanceof Error ? err.message : 'unknown error'
      logger.error('Failed to generate vault statement PDF', message)
      setExportError(VAULT_STATEMENT_EXPORT_ERROR)
    } finally {
      exportInFlight.current = false
      setIsExportLoading(false)
    }
  }, [vault, network])

  return { exportStatement, isExportLoading, exportError }
}
