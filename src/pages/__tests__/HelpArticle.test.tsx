import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { LocaleProvider } from '../../i18n'
import { es } from '../../i18n/es'
import HelpArticle from '../HelpArticle'
import { articles } from '../../help/articles/index'

describe('HelpArticle Page', () => {
  it('renders full article content, breadcrumbs, and feedback widget for valid slug', () => {
    render(
      <MemoryRouter initialEntries={['/help/articles/creating-a-vault']}>
        <Routes>
          <Route path="/help/articles/:slug" element={<HelpArticle />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: /Creating a vault in Disciplr/i })).toBeInTheDocument()
    expect(screen.getAllByText(/Connect Your Stellar Wallet/i).length).toBeGreaterThan(0)
    expect(screen.getByText(/Was this article helpful\?/i)).toBeInTheDocument()
    expect(screen.getByText(/Related Articles/i)).toBeInTheDocument()
  })

  it('renders NotFound component for unknown slug', () => {
    render(
      <MemoryRouter initialEntries={['/help/articles/non-existent-article-slug']}>
        <Routes>
          <Route path="/help/articles/:slug" element={<HelpArticle />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: /404/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: /Page Not Found/i })).toBeInTheDocument()
  })

  it('shows TOC when article has two or more ## headings', () => {
    render(
      <MemoryRouter initialEntries={['/help/articles/how-verification-works']}>
        <Routes>
          <Route path="/help/articles/:slug" element={<HelpArticle />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByRole('navigation', { name: /on this page/i })).toBeInTheDocument()
  })

  it('TOC links move focus to the target heading on click', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/help/articles/how-verification-works']}>
        <Routes>
          <Route path="/help/articles/:slug" element={<HelpArticle />} />
        </Routes>
      </MemoryRouter>,
    )

    const toc = screen.getByRole('navigation', { name: /on this page/i })
    const firstLink = toc.querySelector('a')
    expect(firstLink).not.toBeNull()

    // Spy on the heading's focus method.
    const headingId = firstLink!.getAttribute('href')!.slice(1)
    const heading = document.getElementById(headingId)
    expect(heading).not.toBeNull()
    const focusSpy = vi.spyOn(heading!, 'focus')

    await user.click(firstLink!)
    expect(focusSpy).toHaveBeenCalled()
  })

  it('does not show English-only note under en locale', () => {
    render(
      <LocaleProvider initialLocale="en">
        <MemoryRouter initialEntries={['/help/articles/how-verification-works']}>
          <Routes>
            <Route path="/help/articles/:slug" element={<HelpArticle />} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>,
    )
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('renders Spanish TOC heading and English-only note under es locale', () => {
    sessionStorage.clear()
    render(
      <LocaleProvider initialLocale="es" catalogs={{ es }}>
        <MemoryRouter initialEntries={['/help/articles/how-verification-works']}>
          <Routes>
            <Route path="/help/articles/:slug" element={<HelpArticle />} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>,
    )
    expect(screen.getByRole('navigation', { name: /en esta página/i })).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent(/solo está disponible en inglés/i)
  })

  describe('TOC presence matches ## heading count across all articles', () => {
    it.each(
      articles.map((article) => {
        const h2Count = (article.body.match(/^## /gm) ?? []).length
        return { slug: article.slug, title: article.title, h2Count }
      }),
    )('$title ($slug): TOC shown=$h2Count>=2', ({ slug, h2Count }) => {
      render(
        <MemoryRouter initialEntries={[`/help/articles/${slug}`]}>
          <Routes>
            <Route path="/help/articles/:slug" element={<HelpArticle />} />
          </Routes>
        </MemoryRouter>,
      )

      const toc = screen.queryByRole('navigation', { name: /on this page/i })
      if (h2Count >= 2) {
        expect(toc).toBeInTheDocument()
      } else {
        expect(toc).toBeNull()
      }
    })
  })
})
