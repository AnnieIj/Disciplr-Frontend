import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useSearchParams } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useVerifierStore, type ValidationTask } from '../../Zustand/Store'
import Layout from '../Layout'

const walletHarness = vi.hoisted(() => ({
  current: { status: 'connected', address: 'G_CONNECTED_WALLET' } as {
    status: string
    address: string | null
  },
}))
const verifierStoreHarness = vi.hoisted(() => ({
  state: { pendingValidations: [] as unknown[] },
}))

vi.mock('../MobileDrawer', () => ({ default: () => null }))
vi.mock('../ConfirmationModal', () => ({ ConfirmationModal: () => null }))
vi.mock('../../hooks/useNotificationSync', () => ({ useNotificationSync: () => {} }))
vi.mock('../../notifications/usePushDelivery', () => ({ usePushDelivery: () => {} }))
vi.mock('../../context/WalletContext', () => ({
  useOptionalWallet: () => walletHarness.current,
}))
vi.mock('../../Zustand/Store', () => ({
  useVerifierStore: Object.assign(
    (selector: (state: typeof verifierStoreHarness.state) => unknown) =>
      selector(verifierStoreHarness.state),
    {
      setState: (next: { pendingValidations: unknown[] }) => {
        verifierStoreHarness.state.pendingValidations = next.pendingValidations
      },
      getState: () => verifierStoreHarness.state,
    },
  ),
}))
vi.mock('../Wallet/WalletConnectButton', () => ({ WalletConnectButton: () => null }))
vi.mock('../TrustlineBanner', () => ({ TrustlineBanner: () => null }))
vi.mock('../Notification/NotificationBell', () => ({ default: () => null }))
vi.mock('../ShortcutsHelp', () => ({ ShortcutsHelp: () => null }))
vi.mock('../ToastViewport', () => ({ ToastViewport: () => null }))
vi.mock('../ThemeToggle', () => ({ default: () => null }))
vi.mock('../CommandPalette', () => ({ default: () => null }))
vi.mock('../../utils/useBreakpoint', () => ({ useBreakpoint: () => false }))

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  walletHarness.current = { status: 'connected', address: 'G_CONNECTED_WALLET' }
  useVerifierStore.setState({ pendingValidations: [] })
})

afterEach(() => {
  useVerifierStore.setState({ pendingValidations: [] })
  vi.restoreAllMocks()
})

function pendingTasks(count: number, assignedVerifier?: string): ValidationTask[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `task-${index}`,
    vaultName: `Vault ${index}`,
    owner: 'G_OWNER',
    amount: '10 XLM',
    deadline: '2030-01-01',
    status: 'pending' as const,
    milestone: 'Milestone 1',
    ...(assignedVerifier ? { assignedVerifier } : {}),
  }))
}

function SearchPage() {
  const [params, setParams] = useSearchParams()
  return (
    <label>
      Search help
      <input
        value={params.get('q') ?? ''}
        onChange={(event) => setParams({ q: event.currentTarget.value })}
      />
    </label>
  )
}

function renderLayout(initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Layout>
        <Routes>
          <Route path="/" element={<h1>Home page</h1>} />
          <Route path="/dashboard" element={<h1>Dashboard page</h1>} />
          <Route path="/help/search" element={<SearchPage />} />
          <Route path="*" element={<h1>Not found</h1>} />
        </Routes>
      </Layout>
    </MemoryRouter>,
  )
}

describe('Layout navigation accessibility', () => {
  it('provides a first-tab skip link and moves focus to main when activated', async () => {
    const user = userEvent.setup()
    renderLayout()

    await user.tab()
    const skipLink = screen.getByRole('link', { name: 'Skip to main content' })
    expect(skipLink).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(document.activeElement).toBe(document.getElementById('main-content'))
  })

  it('updates title, announces pathname navigation, and focuses main without announcing initial load', async () => {
    const user = userEvent.setup()
    renderLayout()
    const liveRegion = document.querySelector('[aria-live="polite"]')

    expect(document.title).toBe('Home · Disciplr')
    expect(liveRegion).toBeEmptyDOMElement()
    await user.click(screen.getByRole('link', { name: 'Dashboard' }))

    expect(document.title).toBe('Dashboard · Disciplr')
    expect(liveRegion).toHaveTextContent('Dashboard · Disciplr')
    expect(document.activeElement).toBe(document.getElementById('main-content'))
  })

  it('keeps focus in the search input when only the query changes', async () => {
    const user = userEvent.setup()
    renderLayout('/help/search')
    const input = screen.getByRole('textbox', { name: 'Search help' })

    await user.type(input, 'vault')

    expect(input).toHaveFocus()
    expect(input).toHaveValue('vault')
  })

  it('announces the pending-validation count and caps only the visible badge', () => {
    useVerifierStore.setState({ pendingValidations: pendingTasks(3) })
    const { unmount } = renderLayout()

    const verifierLink = screen.getByRole('link', {
      name: 'Verifier, 3 pending validations',
    })
    expect(verifierLink).toHaveTextContent('3')
    unmount()

    useVerifierStore.setState({ pendingValidations: pendingTasks(120) })
    renderLayout()
    const largeCountLink = screen.getByRole('link', {
      name: 'Verifier, 120 pending validations',
    })
    expect(largeCountLink).toHaveTextContent('99+')
  })

  it('does not show the badge without a connected wallet or on the queue page', () => {
    const { unmount } = renderLayout()
    expect(screen.getByRole('link', { name: 'Verifier' })).not.toHaveTextContent('0')
    unmount()

    useVerifierStore.setState({ pendingValidations: pendingTasks(3) })
    walletHarness.current = { status: 'disconnected', address: null }
    const disconnectedRender = renderLayout()
    const disconnectedLink = screen.getByRole('link', { name: 'Verifier' })
    expect(disconnectedLink).not.toHaveTextContent('3')
    disconnectedRender.unmount()

    walletHarness.current = { status: 'connected', address: 'G_CONNECTED_WALLET' }
    renderLayout('/verifier/queue')
    expect(screen.getByRole('link', { name: 'Verifier' })).not.toHaveTextContent('3')
  })

  it('counts tasks assigned to the connected wallet when assignment data exists', () => {
    useVerifierStore.setState({
      pendingValidations: [
        ...pendingTasks(2, 'G_CONNECTED_WALLET'),
        ...pendingTasks(1, 'G_OTHER_WALLET'),
      ],
    })
    renderLayout()

    expect(
      screen.getByRole('link', { name: 'Verifier, 2 pending validations' }),
    ).toBeInTheDocument()
  })
})