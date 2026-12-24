import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Text } from "../components/Text";
import VaultCard from "../components/VaultCard";
import { Pagination } from "../components/Pagination";
import { WalletConnectButton } from "../components/Wallet/WalletConnectButton";
import { useWallet } from "../context/WalletContext";
import { isApiEnabled, type VaultFilter } from "../services/api";
import { isDemoModeActive } from "../services/demoMode";
import { peek, subscribe } from "../services/queryCache";
import { listVaults, listVaultsPage, vaultsPageCacheKey } from "../services/vaultService";
import { vaultProgressPct } from "../utils/vaultLifecycle";
import { paginate } from "../utils/paginate";
import {
  parseVaultsQuery,
  serializeVaultsQuery,
  filterVaults,
  sortVaults,
  toBackendSort,
  VALID_SCOPES,
  VALID_STATUSES,
  VALID_SORTS,
  type VaultScope,
  type VaultSort,
  type VaultStatusFilter,
} from "../utils/vaultsQuery";
import {
  VAULTS_PAGE_SIZE_OPTIONS,
  persistVaultsPageSize,
  readVaultsPageSize,
} from "../utils/pageSizePref";
import type { Vault } from "../types/vault";
import { useCachedQuery } from "../hooks/useCachedQuery";
import { useOnRecovered } from "../hooks/useOnRecovered";
import { useVaultsPage } from "../hooks/useVaultsPage";
import { useT, type MessageKey } from "../i18n";

const SCOPE_LABEL_KEYS: Record<VaultScope, MessageKey> = {
  all: "vaults.scope.all",
  mine: "vaults.scope.mine",
  verifying: "vaults.scope.verifying",
};

const SORT_LABEL_KEYS: Record<VaultSort, MessageKey> = {
  "-created": "vaults.sort.newest",
  created: "vaults.sort.oldest",
  deadline: "vaults.sort.deadlineSoonest",
  "-deadline": "vaults.sort.deadlineLatest",
  "-amount": "vaults.sort.amountHighToLow",
  amount: "vaults.sort.amountLowToHigh",
};

const STATUS_LABEL_KEYS: Record<VaultStatusFilter, MessageKey> = {
  all: "vaults.status.all",
  active: "vaults.status.active",
  pending_validation: "vaults.status.pending_validation",
  completed: "vaults.status.completed",
  failed: "vaults.status.failed",
  cancelled: "vaults.status.cancelled",
};

const loadVaultsPage = (filter: VaultFilter, signal: AbortSignal) =>
  listVaultsPage(filter, { signal });

export default function Vaults() {
  const t = useT();
  const [searchParams, setSearchParams] = useSearchParams();
  const { address, sessionStatus, connectDemo, isConnecting } = useWallet();

  const queryState = useMemo(() => parseVaultsQuery(searchParams), [searchParams]);
  const { scope, status, q, sort, page } = queryState;

  const [pageSize, setPageSize] = useState(() => readVaultsPageSize());
  // API mode asks the server for one sorted, filtered page. Fixture and demo
  // mode, and the "verifying" scope (the API has no verifier filter), load the
  // list and work on it client-side.
  const serverPaging = isApiEnabled() && !isDemoModeActive() && scope !== "verifying";
  // Vault list via the shared cached-query hook (#1807): subscribes to the
  // "vaults" cache key so invalidateVaultCaches and focus/recovery
  // revalidation refresh this view without a manual reload.
  const { data: vaults, error: queryError, status: queryStatus, refetch } = useCachedQuery<Vault[]>(
    "vaults",
    () => listVaults(),
    { enabled: !serverPaging },
  );

  // Search input with 200ms debounce
  const [searchInput, setSearchInput] = useState(q);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  const updateQueryParams = useCallback(
    (updates: Partial<typeof queryState>) => {
      const nextState = { ...queryState, ...updates };
      const nextParams = serializeVaultsQuery(nextState);
      setSearchParams(nextParams);
    },
    [queryState, setSearchParams],
  );

  const handlePageSizeChange = (size: number) => {
    const nextSize = persistVaultsPageSize(size);
    setPageSize(nextSize);
    updateQueryParams({ page: 1 });
  };

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      updateQueryParams({ q: value, page: 1 });
    }, 200);
  };

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const isWalletConnected = Boolean(address?.trim()) && sessionStatus === "authenticated";
  const normalizedUserAddress = isWalletConnected ? address?.trim() : null;
  const requiresWallet = scope === "mine" || scope === "verifying";

  const serverFilter = useMemo<VaultFilter>(
    () => ({
      ...(scope === "mine" && normalizedUserAddress ? { creator: normalizedUserAddress } : {}),
      ...(status !== "all" ? { status } : {}),
      page,
      pageSize,
      ...toBackendSort(sort),
    }),
    [scope, normalizedUserAddress, status, page, pageSize, sort],
  );
  const serverEnabled = serverPaging && (!requiresWallet || isWalletConnected);
  const serverPage = useVaultsPage(loadVaultsPage, serverFilter, pageSize, serverEnabled);
  const reloadServerPage = serverPage.retry;

  // Refetch the page when a write (or a wallet switch) drops it from the cache.
  useEffect(() => {
    if (!serverEnabled) return;
    const key = vaultsPageCacheKey(serverFilter);
    return subscribe(key, () => {
      if (!peek(key)) reloadServerPage();
    });
  }, [serverEnabled, serverFilter, reloadServerPage]);
  useOnRecovered(() => {
    if (serverEnabled) reloadServerPage();
  });

  const loading = serverPaging
    ? serverEnabled && serverPage.status === "loading"
    : queryStatus === "pending" && vaults === undefined;
  const error = serverPaging
    ? serverEnabled ? serverPage.error : null
    : queryError ? queryError.message : null;
  const retry = useCallback(() => {
    if (serverPaging) reloadServerPage();
    else void refetch();
  }, [serverPaging, reloadServerPage, refetch]);

  // listVaults has no creator filter; scope ("mine"/"verifying") is applied
  // client-side by filterVaults below. Fetching, caching, focus revalidation,
  // and recovery revalidation are handled by useCachedQuery above.

  // Filter and sort
  const filteredVaults = useMemo(() => {
    if (requiresWallet && !isWalletConnected) return [];
    if (serverPaging) {
      // Scope and status were applied by the server; it has no text search.
      return filterVaults(serverPage.items, { scope: "all", status: "all", q });
    }
    if (!vaults) return [];
    return filterVaults(vaults, {
      scope,
      status,
      q,
      userAddress: normalizedUserAddress,
    });
  }, [serverPaging, serverPage.items, vaults, requiresWallet, isWalletConnected, scope, status, q, normalizedUserAddress]);

  const sortedVaults = useMemo(() => {
    return serverPaging ? filteredVaults : sortVaults(filteredVaults, sort);
  }, [serverPaging, filteredVaults, sort]);

  // Paginate with clamping
  const paginationResult = useMemo(() => {
    if (serverPaging) {
      return {
        items: sortedVaults,
        currentPage: page,
        pageCount: Math.max(1, Math.ceil(serverPage.total / pageSize)),
        totalItems: serverPage.total,
        pageSize,
      };
    }
    return paginate(sortedVaults, page, pageSize);
  }, [serverPaging, serverPage.total, sortedVaults, page, pageSize]);

  // Clamp page in URL if requested page exceeds valid page count after filtering
  useEffect(() => {
    if (serverPaging) {
      // The server has no such page (any more): start over from page 1.
      const settled = serverPage.status === "data" || serverPage.status === "empty";
      if (serverEnabled && settled && page > paginationResult.pageCount) {
        updateQueryParams({ page: 1 });
      }
      return;
    }
    if (sortedVaults.length > 0 && page > paginationResult.pageCount) {
      updateQueryParams({ page: paginationResult.pageCount });
    }
  }, [serverPaging, serverEnabled, serverPage.status, sortedVaults.length, page, paginationResult.pageCount, updateQueryParams]);

  // Tab navigation with keyboard (arrow keys, Home, End)
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    const count = VALID_STATUSES.length;
    let nextIndex = currentIndex;

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      nextIndex = (currentIndex + 1) % count;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      nextIndex = (currentIndex - 1 + count) % count;
    } else if (event.key === "Home") {
      event.preventDefault();
      nextIndex = 0;
    } else if (event.key === "End") {
      event.preventDefault();
      nextIndex = count - 1;
    } else {
      return;
    }

    const nextStatus = VALID_STATUSES[nextIndex];
    updateQueryParams({ status: nextStatus, page: 1 });
    tabButtonRefs.current[nextIndex]?.focus();
  };

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto", padding: "var(--spacing-4)" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
        <div>
          <Text role="title" as="h1">{t("vaults.title")}</Text>
          <Text role="body" as="p" style={{ color: "var(--muted)", margin: "4px 0 0" }}>
            {t("vaults.subtitle")}
          </Text>
        </div>
        <Link to="/vaults/create" className="header-link header-cta">{t("vaults.createCta")}</Link>
      </div>

      {/* Scope Selector */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        {VALID_SCOPES.map((s) => {
          const isSelected = scope === s;
          return (
            <button
              key={s}
              type="button"
              onClick={() => updateQueryParams({ scope: s, page: 1 })}
              aria-pressed={isSelected}
              style={{
                padding: "8px 16px",
                borderRadius: "var(--radius)",
                fontWeight: isSelected ? 600 : 500,
                fontSize: 14,
                cursor: "pointer",
                border: "1px solid var(--border)",
                background: isSelected ? "var(--surface)" : "transparent",
                color: isSelected ? "var(--text)" : "var(--muted)",
                boxShadow: isSelected ? "0 1px 2px rgba(0,0,0,0.05)" : "none",
              }}
            >
              {t(SCOPE_LABEL_KEYS[s])}
            </button>
          );
        })}
      </div>

      {/* Search & Sort Bar */}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
        <div style={{ flex: "1 1 260px" }}>
          <label htmlFor="vault-search-input" className="sr-only">{t("vaults.search.label")}</label>
          <input
            id="vault-search-input"
            type="search"
            value={searchInput}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder={t("vaults.search.placeholder")}
            aria-label={t("vaults.search.ariaLabel")}
            style={{
              width: "100%",
              padding: "8px 12px",
              borderRadius: "var(--radius)",
              border: "1px solid var(--border)",
              background: "var(--surface)",
              color: "var(--text)",
              font: "inherit",
              fontSize: 14,
            }}
          />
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
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <label htmlFor="vault-page-size-select" style={{ fontSize: 14, color: "var(--muted)" }}>
            Page size:
          </label>
          <select
            id="vault-page-size-select"
            value={pageSize}
            onChange={(e) => handlePageSizeChange(Number(e.target.value))}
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
            {VAULTS_PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size} per page
              </option>
            ))}
          </select>
          {!loading && !error && paginationResult.totalItems > 0 && (
            <span
              aria-live="polite"
              style={{ fontSize: 14, color: "var(--muted)" }}
            >
              Showing{" "}
              {(paginationResult.currentPage - 1) * paginationResult.pageSize + 1}
              {"-"}
              {Math.min(
                paginationResult.currentPage * paginationResult.pageSize,
                paginationResult.totalItems,
              )}{" "}
              of {paginationResult.totalItems}
            </span>
          )}
        </div>
      </div>

      {serverPaging && q.length > 0 && (
        <p style={{ fontSize: 14, color: "var(--muted)", margin: "0 0 16px" }}>
          Search only covers the vaults on this page.
        </p>
      )}

      {/* Status Filter Tabs */}
      <div
        role="tablist"
        aria-label={t("vaults.status.tablistAria")}
        style={{ display: "flex", gap: 8, margin: "16px 0", flexWrap: "wrap" }}
      >
        {VALID_STATUSES.map((st, idx) => {
          const isSelected = status === st;
          return (
            <button
              key={st}
              ref={(el) => {
                tabButtonRefs.current[idx] = el;
              }}
              id={`vaults-tab-${st}`}
              role="tab"
              aria-selected={isSelected}
              aria-controls="vaults-tabpanel"
              tabIndex={isSelected ? 0 : -1}
              onClick={() => updateQueryParams({ status: st, page: 1 })}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              style={{
                padding: "6px 14px",
                borderRadius: 999,
                cursor: "pointer",
                border: "1px solid var(--border, #8884)",
                font: "inherit",
                fontSize: 13,
                background: isSelected ? "var(--accent)" : "transparent",
                color: isSelected ? "var(--accent-fg)" : "inherit",
              }}
            >
              {t(STATUS_LABEL_KEYS[st])}
            </button>
          );
        })}
      </div>

      {/* Main Tabpanel */}
      <div
        id="vaults-tabpanel"
        role="tabpanel"
        aria-labelledby={`vaults-tab-${status}`}
      >
        {/* Error State with Retry */}
        {error && (
          <div
            role="alert"
            style={{
              padding: "2rem 1rem",
              textAlign: "center",
              background: "var(--danger-transparent, #fff5f5)",
              border: "1px solid var(--danger, #e53e3e)",
              borderRadius: "var(--radius)",
              color: "var(--danger, #e53e3e)",
              margin: "16px 0",
            }}
          >
            <p style={{ margin: "0 0 12px" }}>{error}</p>
            <button
              type="button"
              onClick={retry}
              style={{
                padding: "6px 16px",
                borderRadius: "var(--radius)",
                background: "var(--accent)",
                color: "var(--accent-fg)",
                border: "none",
                cursor: "pointer",
                font: "inherit",
              }}
            >
              {t("vaults.retry")}
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading && !error && (
          <p aria-live="polite" style={{ color: "var(--muted)", margin: "24px 0" }}>
            {t("vaults.loading")}
          </p>
        )}

        {/* Wallet Connect Prompt when scope requires wallet */}
        {!loading && !error && requiresWallet && !isWalletConnected && (
          <div
            role="main"
            aria-labelledby="connect-wallet-heading"
            style={{
              textAlign: "center",
              padding: "3rem 1rem",
              background: "var(--surface)",
              borderRadius: "var(--radius)",
              border: "1px solid var(--border)",
              margin: "16px 0",
            }}
          >
            <h2 id="connect-wallet-heading" style={{ fontSize: "1.25rem", margin: "0 0 8px" }}>
              Connect your wallet
            </h2>
            <p style={{ color: "var(--muted)", margin: "0 0 16px" }}>
              You need a connected wallet to view {scope === "mine" ? "your created vaults" : "vaults you verify"}.
            </p>
            {isConnecting && <p aria-live="polite">Connecting…</p>}
            <div style={{ display: "inline-block" }}>
              <WalletConnectButton />
            </div>
            <p style={{ marginTop: "1rem" }}>
              No Freighter wallet?{" "}
              <button
                type="button"
                onClick={connectDemo}
                style={{
                  background: "none",
                  border: 0,
                  color: "var(--accent)",
                  textDecoration: "underline",
                  cursor: "pointer",
                  font: "inherit",
                }}
              >
                Try the demo account
              </button>
            </p>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && (!requiresWallet || isWalletConnected) && filteredVaults.length === 0 && (
          <div style={{ textAlign: "center", padding: "3rem 1rem", color: "var(--muted)" }}>
            <p style={{ margin: "0 0 8px" }}>{t("vaults.empty.message")}</p>
            <p>
              <Link to="/vaults/create" style={{ color: "var(--accent)" }}>
                {t("vaults.empty.cta")}
              </Link>
            </p>
          </div>
        )}

        {/* A page search with no match must still allow moving to other pages */}
        {!loading && !error && serverEnabled && filteredVaults.length === 0 && paginationResult.pageCount > 1 && (
          <div style={{ marginTop: 24 }}>
            <Pagination
              pagination={paginationResult}
              onPageChange={(newPage) => updateQueryParams({ page: newPage })}
              ariaLabel={t("vaults.paginationAria")}
            />
          </div>
        )}

        {/* Vault Grid */}
        {!loading && !error && (!requiresWallet || isWalletConnected) && filteredVaults.length > 0 && (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                gap: 16,
              }}
            >
              {paginationResult.items.map((v) => (
                <VaultCard
                  key={v.id}
                  id={v.id}
                  name={v.name}
                  amount={v.amount}
                  currency={v.currency}
                  status={v.status}
                  deadline={v.deadline}
                  progressPct={vaultProgressPct(v)}
                  linkTo={`/vaults/${v.id}`}
                />
              ))}
            </div>

            {/* Pagination Controls */}
            {paginationResult.pageCount > 1 && (
              <div style={{ marginTop: 24 }}>
                <Pagination
                  pagination={paginationResult}
                  onPageChange={(newPage) => updateQueryParams({ page: newPage })}
                  ariaLabel={t("vaults.paginationAria")}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
