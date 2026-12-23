import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { en } from '../../i18n/en'
import { es } from '../../i18n/es'
import type { Locale } from '../../i18n'

const FALLBACK_API = 'https://disciplr-api.vercel.app'

async function renderDocs(apiBase?: string, locale: Locale = 'en') {
  vi.resetModules()
  vi.stubEnv('VITE_API', apiBase)
  const { default: Docs } = await import('../Docs')
  // Imported after resetModules so the provider shares its context with Docs.
  const { LocaleProvider } = await import('../../i18n')

  return render(
    <LocaleProvider initialLocale={locale}>
      <MemoryRouter>
        <Docs />
      </MemoryRouter>
    </LocaleProvider>,
  )
}

function expectSafeExternalLinks() {
  const externalLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('target') === '_blank')
  expect(externalLinks.length).toBeGreaterThan(0)
  externalLinks.forEach((link) => {
    const rel = link.getAttribute('rel')?.split(/\s+/) ?? []
    expect(rel).toContain('noopener')
    expect(rel).toContain('noreferrer')
  })
}

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('Docs page API URLs and links', () => {
  it('uses the fallback API host in links and curl examples when VITE_API is unset', async () => {
    await renderDocs()

    expect(screen.getByRole('link', { name: FALLBACK_API })).toHaveAttribute('href', FALLBACK_API)
    expect(screen.getByRole('link', { name: 'OpenAPI spec' })).toHaveAttribute(
      'href',
      `${FALLBACK_API}/api/openapi.json`,
    )
    expect(screen.getByText(new RegExp(`curl ${FALLBACK_API}/api/vaults`))).toBeInTheDocument()
    expect(screen.getByText(new RegExp(`VITE_API=${FALLBACK_API}/api npm run dev`))).toBeInTheDocument()

    expectSafeExternalLinks()
  })

  it('strips a trailing /api from VITE_API and keeps links safe', async () => {
    const apiBase = 'https://x.test'
    await renderDocs(`${apiBase}/api/`)

    expect(screen.getByRole('link', { name: apiBase })).toHaveAttribute('href', apiBase)
    expect(screen.getByRole('link', { name: 'OpenAPI spec' })).toHaveAttribute(
      'href',
      `${apiBase}/api/openapi.json`,
    )
    expect(screen.getByText(new RegExp(`curl ${apiBase}/api/vaults`))).toBeInTheDocument()
    expectSafeExternalLinks()
  })

  it('keeps internal navigation targets correct', async () => {
    await renderDocs()

    const links = screen.getAllByRole('link')
    const internalHrefs = links
      .map((link) => link.getAttribute('href'))
      .filter((href) => href?.startsWith('/'))

    expect(internalHrefs).toEqual(
      expect.arrayContaining(['/vaults/create', '/dashboard', '/vaults']),
    )
  })
})

describe('Docs page localization', () => {
  const codeText = (root: HTMLElement) =>
    Array.from(root.querySelectorAll('pre, code'), (node) => node.textContent)
  const outline = (root: HTMLElement) =>
    Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6'), (node) => node.tagName)
  const hrefs = (root: HTMLElement) =>
    Array.from(root.querySelectorAll('a'), (node) => node.getAttribute('href')).sort()

  it('renders Spanish prose with the same code, links and heading structure as English', async () => {
    const english = await renderDocs()
    const expected = {
      code: codeText(english.container),
      outline: outline(english.container),
      hrefs: hrefs(english.container),
    }
    english.unmount()

    const { container } = await renderDocs(undefined, 'es')

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Documentación')
    expect(screen.getByRole('link', { name: 'especificación OpenAPI' })).toBeInTheDocument()
    expect(expected.code).toContain(`npm install\nVITE_API=${FALLBACK_API}/api npm run dev`)
    expect(codeText(container)).toEqual(expected.code)
    expect(outline(container)).toEqual(expected.outline)
    expect(hrefs(container)).toEqual(expected.hrefs)
  })

  it.each(['en', 'es'] as const)('leaves no unresolved message markup in %s', async (locale) => {
    const { container } = await renderDocs(undefined, locale)
    expect(container.textContent).not.toMatch(/[<>{}]/)
  })

  it.each([
    ['en', en],
    ['es', es],
  ] as const)('copies the verbatim snippet and announces it politely in %s', async (locale, messages) => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    await renderDocs(undefined, locale)

    const button = screen.getByRole('button', { name: messages['docs.copy.setup'] })
    const status = button.parentElement!.querySelector('[role="status"]')
    expect(status).toHaveAttribute('aria-live', 'polite')
    expect(status).toBeEmptyDOMElement()

    fireEvent.click(button)

    await waitFor(() => expect(status).toHaveTextContent(messages['docs.copy.copied']!))
    expect(writeText).toHaveBeenCalledWith(`npm install\nVITE_API=${FALLBACK_API}/api npm run dev`)
  })

  it('announces a clipboard failure in the selected language', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
    await renderDocs(undefined, 'es')

    fireEvent.click(screen.getByRole('button', { name: 'Copiar comandos de ejemplo de la API' }))

    expect(await screen.findByText(es['docs.copy.failed']!)).toBeInTheDocument()
  })
})
