import { useEffect, useMemo, useRef } from 'react'
import { Link, MemoryRouter } from 'react-router-dom'
import { Text } from '../components/Text'
import { StatusChip } from '../components/StatusChip'
import { Pagination } from '../components/Pagination'
import { isApiMode, type VaultFilter } from '../services/api'
import { listVaultsPage, type VaultsPage } from '../services/vaultService'
import { DEMO_VAULTS, mergeDemoVaults } from '../services/demoVaults'
import { useVaultsPage } from '../hooks/useVaultsPage'
import {
  filterVaults,
  paginateVaults,
  sortVaults,
  toBackendSortField,
  useVaultsQuery,
  VAULT_SORT_FIELD_BY_KEY,
} from '../utils/vaultsQuery'
import { VAULT_STATUS_ORDER, type Vault } from '../types/vault'

const DEFAULT_FETCH = () => Promise.resolve([] as Vault[])

const SORT_LABELS: Record<string, string> = {
  recent: 'Newest',
  amount: 'Amount',
  deadline: 'Deadline',
  status: 'Status',
}

const STATUS_LABEL_KEYS: Record<VaultStatusFilter, MessageKey> = {
  all: "vaults.status.all",
  active: "vaults.status.active",
  pending_validation: "vaults.status.pending_validation",
  completed: "vaults.status.completed",
  failed: "vaults.status.failed",
  cancelled: "vaults.status.cancelled",
};

const controlStyle = {
  background: 'var(--bg)',
  color: 'var(--text)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius)',
  padding: '0.65rem 0.75rem',
} as const

export interface VaultsProps {
  /** Fixture/demo loader returning every vault; ignored in API mode. */
  fetchVaults?: () => Promise<Vault[]>
  /** Page loader used in API mode; defaults to the real vault service. */
  fetchVaultsPage?: (filter: VaultFilter, signal: AbortSignal) => Promise<VaultsPage>
  /** Overrides the API/fixture mode detection. */
  mode?: 'api' | 'fixture'
  /** Demo overlay rows merged into fixture-mode results. */
  demoVaults?: readonly Vault[]
}

export function VaultsInner({
  fetchVaults = DEFAULT_FETCH,
  fetchVaultsPage,
  mode,
  demoVaults,
}: VaultsProps) {
  const resolvedMode: 'api' | 'fixture' = mode ?? (isApiMode() ? 'api' : 'fixture')
  const { query, update, setPage } = useVaultsQuery()

  // Keep the fixture loader in a ref so prop identity never re-triggers fetches.
  const fixtureFetchRef = useRef(fetchVaults)
  fixtureFetchRef.current = fetchVaults

  const loader = useMemo(() => {
    if (resolvedMode === 'api') {
      return (
        filter: VaultFilter,
        signal: AbortSignal,
      ): Promise<VaultsPage> =>
        fetchVaultsPage
          ? fetchVaultsPage(filter, signal)
          : listVaultsPage(filter, { signal })
    }
    return async (): Promise<VaultsPage> => {
      const fetched = await fixtureFetchRef.current()
      // The demo overlay augments real fixture rows; with no rows at all the
      // explorer keeps its empty state instead of inventing data. An injected
      // overlay joins the built-in demo rows rather than replacing them.
      const overlay = demoVaults ? [...DEMO_VAULTS, ...demoVaults] : DEMO_VAULTS
      const merged =
        fetched.length > 0 ? mergeDemoVaults(fetched, overlay) : [...fetched]
      return { items: merged, total: merged.length }
    }
  }, [resolvedMode, fetchVaultsPage, demoVaults])

  // API mode translates the URL state into backend query params; fixture mode
  // sends a bare request and keeps filtering/sorting/paging on the client.
  const filter: VaultFilter = useMemo(() => {
    if (resolvedMode === 'fixture') {
      return { pageSize: query.pageSize }
    }
    return {
      page: query.page,
      pageSize: query.pageSize,
      sortBy: toBackendSortField(query.sortBy),
      sortOrder: query.sortOrder,
      status: query.status,
    }
  }, [resolvedMode, query])

  const { items, total, status, retry } = useVaultsPage(loader, filter, query.pageSize)

  // Fixture path: filter, sort and paginate locally, including client-side search.
  const fixtureView = useMemo(() => {
    if (resolvedMode === 'api') return null
    const filtered = filterVaults(items, query.status, query.search)
    const sorted = sortVaults(filtered, query.sortBy, query.sortOrder)
    return paginateVaults(sorted, query.page, query.pageSize)
  }, [resolvedMode, items, query])

  // API mode has no server-side search param yet, so search text filters the
  // returned page client-side and the UI says so.
  const visibleVaults = useMemo(() => {
    if (resolvedMode === 'fixture') return fixtureView?.items ?? []
    const needle = query.search.trim().toLowerCase()
    if (needle.length === 0) return items
    return items.filter((vault) => vault.name.toLowerCase().includes(needle))
  }, [resolvedMode, fixtureView, items, query.search])

  const serverTotal = resolvedMode === 'api' ? total : fixtureView?.totalItems ?? 0
  const pageCount = Math.max(1, Math.ceil(serverTotal / Math.max(1, query.pageSize)))

  // A page index that no longer exists (typically after a filter change)
  // resets to page 1 and the URL is updated to match.
  useEffect(() => {
    if (status === 'loading' || status === 'error') return
    if (query.page > pageCount) {
      setPage(1)
    }
  }, [status, query.page, pageCount, setPage])

  const filtersActive = query.status !== 'all' || query.search.trim().length > 0

  return (
    <div className="flex flex-col gap-6">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <Text role="display" as="h1">Your Vaults</Text>
          <Text role="body" as="p" style={{ color: 'var(--muted)', margin: 0 }}>
            View and manage your productivity vaults.
          </Text>
        </div>
        <Link to="/vaults/create" className="header-link header-cta">{t("vaults.createCta")}</Link>
      </div>

      <section
        className="flex flex-col md:flex-row gap-4 p-4 border rounded-lg flex-wrap"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
        aria-label="Vault filters"
      >
        <label className="flex flex-col gap-1 flex-1">
          <Text role="caption" as="span" style={{ color: 'var(--muted)' }}>Search vaults</Text>
          <input
            aria-label="Search vaults"
            value={query.search}
            onChange={(event) => update({ search: event.target.value })}
            placeholder="Search vaults"
            style={controlStyle}
          />
        </label>
        <label className="flex flex-col gap-1">
          <Text role="caption" as="span" style={{ color: 'var(--muted)' }}>Status</Text>
          <select
            aria-label="Filter vaults by status"
            value={query.status}
            onChange={(event) => update({ status: event.target.value as typeof query.status })}
            style={controlStyle}
          >
            <option value="all">All statuses</option>
            {VAULT_STATUS_ORDER.map((vaultStatus) => (
              <option key={vaultStatus} value={vaultStatus}>{vaultStatus}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <Text role="caption" as="span" style={{ color: 'var(--muted)' }}>Sort by</Text>
          <select
            aria-label="Sort vaults"
            value={query.sortBy}
            onChange={(event) => update({ sortBy: event.target.value as keyof typeof VAULT_SORT_FIELD_BY_KEY })}
            style={controlStyle}
          >
            {Object.keys(VAULT_SORT_FIELD_BY_KEY).map((sortKey) => (
              <option key={sortKey} value={sortKey}>{SORT_LABELS[sortKey] ?? sortKey}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <Text role="caption" as="span" style={{ color: 'var(--muted)' }}>Order</Text>
          <select
            aria-label="Sort direction"
            value={query.sortOrder}
            onChange={(event) => update({ sortOrder: event.target.value as 'asc' | 'desc' })}
            style={controlStyle}
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>
        </label>
      </section>

      {resolvedMode === 'api' && query.search.trim().length > 0 && (
        <Text role="caption" as="p" style={{ color: 'var(--muted)', margin: 0 }}>
          Search applies to the currently loaded page; the vaults API does not
          support server-side search yet.
        </Text>
      )}

      {status === 'loading' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <Skeleton /><Skeleton /><Skeleton />
        </div>
      )}

      {status === 'empty' && (
        <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
          {filtersActive ? (
            <Text role="body" as="p">No vaults match the current filters.</Text>
          ) : (
            <Text role="body" as="p">You don’t have any vaults yet.</Text>
          )}
          <Link to="/vaults/create">Create your first vault</Link>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <label htmlFor="vault-sort-select" style={{ fontSize: 14, color: "var(--muted)" }}>
            {t("vaults.sort.label")}
          </label>
          <select
            id="vault-sort-select"
            value={sort}
            onChange={(e) => updateQueryParams({ sort: e.target.value as VaultSort, page: 1 })}
            aria-label={t("vaults.sort.ariaLabel")}
            style={{
              padding: "8px 12px",
              borderRadius: "var(--radius)",
              border: "1px solid var(--border)",
              background: "var(--surface)",
              color: "var(--text)",
              font: "inherit",
              fontSize: 14,
            }}
          >
            {VALID_SORTS.map((s) => (
              <option key={s} value={s}>
                {t(SORT_LABEL_KEYS[s])}
              </option>
            ))}
          </select>
        </div>
      )}

      {status === 'data' && visibleVaults.length === 0 && filtersActive && (
        <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
          <Text role="body" as="p">No vaults match the current filters.</Text>
        </div>
      )}

      {status === 'data' && (
        <>
          {visibleVaults.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {visibleVaults.map((vault) => (
                <Link
                  key={vault.id}
                  to={`/vaults/${vault.id}`}
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <div style={{
                    background: 'var(--surface)', border: '1px solid var(--border)',
                    borderRadius: 'var(--radius)', padding: '1rem 1.25rem',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    flexWrap: 'wrap', gap: '0.75rem',
                  }}>
                    <div>
                      <Text role="body" as="div" style={{ fontWeight: 600, marginBottom: 4 }}>{vault.name}</Text>
                      <Text role="caption" as="div" style={{ color: 'var(--muted)' }}>
                        Deadline: {new Date(vault.deadline).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                      </Text>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <Text role="body" as="span" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                        {vault.amount.toLocaleString()} {vault.currency}
                      </Text>
                      <StatusChip status={vault.status} />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
          {(visibleVaults.length > 0 || resolvedMode === 'api') && (
            <Pagination
              page={query.page}
              pageCount={pageCount}
              total={serverTotal}
              label="vaults"
              onPageChange={setPage}
            />
          )}
        </>
      )}
    </div>
  )
}

// Default export wraps with MemoryRouter for standalone usage;
// tests that need router control can wrap themselves.
export default function Vaults(props: VaultsProps = {}) {
  return (
    <MemoryRouter>
      <VaultsInner {...props} />
    </MemoryRouter>
  )
}
