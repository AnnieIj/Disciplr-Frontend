import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ExportMenu, type ExportMenuProps } from '../ExportMenu'

function renderMenu(overrides: Partial<ExportMenuProps> = {}) {
  const props: ExportMenuProps = {
    onExportCsv: vi.fn(),
    onExportPdf: vi.fn(),
    onServerExport: vi.fn(),
    onCancelServerExport: vi.fn(),
    csvDisabled: false,
    isExportLoading: false,
    exportError: null,
    serverExportDisabled: false,
    serverExportPhase: 'idle',
    serverExportProgress: null,
    serverExportMessage: null,
    ...overrides,
  }
  render(<ExportMenu {...props} />)
  return props
}

describe('ExportMenu server export', () => {
  it('disables the server export action while a job is running', () => {
    const props = renderMenu({
      serverExportDisabled: true,
      serverExportPhase: 'running',
      serverExportMessage: 'Your full export is being prepared.',
    })
    const button = screen.getByRole('button', { name: /full export \(server\)/i })

    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(props.onServerExport).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent('Your full export is being prepared.')
  })

  it('provides a local cancel action during polling', () => {
    const props = renderMenu({
      serverExportPhase: 'queued',
      serverExportMessage: 'Your full export is queued.',
    })

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(props.onCancelServerExport).toHaveBeenCalledOnce()
  })
})
