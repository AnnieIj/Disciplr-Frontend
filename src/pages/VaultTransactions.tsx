import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { Text } from "../components/Text";
import Skeleton from "../components/Skeleton";
import Breadcrumb from "../components/Breadcrumb";
import { Pagination } from "../components/Pagination";
import {
  SortableHeader,
  SortLiveRegion,
  formatSortAnnouncement,
} from "../components/SortableHeader";
import { useWallet } from "../context/WalletContext";
import { getVault, getTransactions } from "../services/vaultService";
import { isValidVaultRouteId } from "../utils/vaultState";
import { getExplorerTxUrl } from "../utils/explorer";
import { truncateMiddle } from "../utils/truncate";
import { formatUsdc } from "../utils/format";
import { computeTxTotals } from "../utils/txTotals";
import { paginate } from "../utils/paginate";
import {
  VAULT_TRANSACTIONS_PAGE_SIZE_OPTIONS,
  persistVaultTransactionsPageSize,
  readVaultTransactionsPageSize,
} from "../utils/pageSizePref";
import {
  sortTransactions,
  type TransactionSortDir,
  type TransactionSortKey,
} from "../utils/sortTransactions";
import { TRANSACTION_SORT_KEYS } from "../utils/transactionsQuery";
import { exportTransactionsCsv, buildVaultTransactionsFilename } from "../utils/csv";
import type { Vault, VaultTransaction } from "../types/vault";
import { InvalidIdView, NotFoundView } from "../components/vault/VaultStateViews";

const TX_LABELS: Record<string, string> = {
  create: "Vault Created",
  validate: "Milestone Validated",
  release: "Funds Released",
  redirect: "Funds Redirected",
  unknown: "Unknown Transaction",
};

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Parse the `?page=` search param into a positive integer (default 1). */
function parsePageParam(value: string | null): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

function parseSortKey(value: string | null): TransactionSortKey {
  return value && (TRANSACTION_SORT_KEYS as readonly string[]).includes(value)
    ? (value as TransactionSortKey)
    : "timestamp";
}

function parseSortDir(value: string | null): TransactionSortDir {
  return value === "asc" || value === "desc" ? value : "desc";
}

export default function VaultTransactions() {
  const { id } = useParams<{ id: string }>();
  const { network } = useWallet();
  const [searchParams, setSearchParams] = useSearchParams();

  // Page and sort live in the URL so they survive refreshes and back/forward.
  const page = parsePageParam(searchParams.get("page"));
  const sortKey = parseSortKey(searchParams.get("sort"));
  const sortDir = parseSortDir(searchParams.get("dir"));

  const [loading, setLoading] = useState(true);
  const [vault, setVault] = useState<Vault | null>(null);
  const [transactions, setTransactions] = useState<VaultTransaction[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState(() => readVaultTransactionsPageSize());
  const pageSizeSelectId = `${useId()}-vault-tx-page-size`;
  const [exportStatus, setExportStatus] = useState("");
  const [sortAnnouncement, setSortAnnouncement] = useState("");

  const isValidId = isValidVaultRouteId(id);

  useEffect(() => {
    if (!isValidId || !id) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setNotFound(false);

    Promise.all([getVault(id), getTransactions(id)])
      .then(([vaultData, txs]) => {
        if (cancelled) return;
        if (!vaultData) {
          setNotFound(true);
          setLoading(false);
          return;
        }
        setVault(vaultData);
        setTransactions(txs ?? []);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load transactions.");
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, isValidId]);

  useEffect(() => {
    if (vault?.name) {
      document.title = `${vault.name} · Disciplr`;
    }
  }, [vault?.name]);

  const sortedTransactions = useMemo(
    () => sortTransactions(transactions, sortKey, sortDir),
    [transactions, sortKey, sortDir],
  );

  const totals = useMemo(() => computeTxTotals(transactions), [transactions]);

  const pagination = useMemo(
    () => paginate(sortedTransactions, page, pageSize),
    [sortedTransactions, page, pageSize],
  );

  const goToPage = useCallback(
    (nextPage: number) => {
      const next = new URLSearchParams(searchParams);
      if (nextPage > 1) next.set("page", String(nextPage));
      else next.delete("page");
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handlePageSizeChange = useCallback(
    (rawSize: number) => {
      const nextSize = persistVaultTransactionsPageSize(rawSize);
      const firstVisibleIndex = (pagination.currentPage - 1) * pageSize;
      const nextPage = Math.floor(firstVisibleIndex / nextSize) + 1;
      setPageSize(nextSize);
      goToPage(nextPage);
    },
    [pagination.currentPage, pageSize, goToPage],
  );

  // Keep ?page within range when the list shrinks or the sort order changes.
  // Guard on a non-empty list so the clamp does not fire while data is loading
  // (an empty list would otherwise reset a deep-linked page back to 1).
  useEffect(() => {
    if (sortedTransactions.length > 0 && page > pagination.currentPage) {
      goToPage(pagination.currentPage);
    }
  }, [sortedTransactions.length, page, pagination.currentPage, goToPage]);

  const handleSort = useCallback(
    (key: TransactionSortKey, nextDir: TransactionSortDir, label: string) => {
      const next = new URLSearchParams(searchParams);
      next.set("sort", key);
      next.set("dir", nextDir);
      next.delete("page");
      setSearchParams(next, { replace: true });
      setSortAnnouncement(formatSortAnnouncement(label, nextDir));
    },
    [searchParams, setSearchParams],
  );

  const handleExportCsv = useCallback(() => {
    if (sortedTransactions.length === 0) return;
    const filename = buildVaultTransactionsFilename(vault?.id ?? id ?? "", new Date());
    const exportRows = sortedTransactions.map((tx) => ({
      id: tx.id,
      type: tx.type,
      vault: vault?.name ?? vault?.id ?? id ?? "",
      amount: tx.rawAmount ?? tx.amount ?? 0,
      fee: tx.fee ?? null,
      status: "confirmed",
      timestamp: tx.timestamp,
      hash: tx.hash,
    }));
    exportTransactionsCsv(exportRows, filename, {
      explorerUrl: (hash: string) => getExplorerTxUrl(hash, network) ?? "",
    });
    setExportStatus(
      `Exported ${sortedTransactions.length} ${sortedTransactions.length === 1 ? "transaction" : "transactions"}`,
    );
  }, [sortedTransactions, vault?.id, vault?.name, id, network]);

  if (!isValidId) {
    return <InvalidIdView id={id ?? ""} />;
  }

  if (loading) {
    return (
      <div style={{ maxWidth: "var(--container-detail, 1024px)", margin: "0 auto", padding: "1.5rem 1rem 3rem" }}>
        <Skeleton className="w-full h-12" style={{ marginBottom: "1.5rem" }} />
        <Skeleton className="w-full h-64" />
      </div>
    );
  }

  if (notFound || !vault) {
    return <NotFoundView id={id ?? ""} />;
  }

  return (
    <div style={{ maxWidth: "var(--container-detail, 1024px)", margin: "0 auto", padding: "1.5rem 1rem 3rem" }}>
      <Breadcrumb
        segments={[
          { label: "Dashboard", to: "/dashboard" },
          { label: "Vaults", to: "/vaults" },
          { label: vault.name, to: `/vaults/${vault.id}` },
          { label: "Transactions" },
        ]}
      />

      <Link
        to={`/vaults/${vault.id}`}
        style={{
          display: "inline-block",
          marginBottom: "1rem",
          color: "var(--muted)",
          textDecoration: "none",
          fontSize: 13,
        }}
      >
        ← Back to Vault
      </Link>

      <div
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius)",
          padding: "1.25rem",
          marginBottom: "1.5rem",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "1rem",
          }}
        >
          <div>
            <Text role="title" as="h1" style={{ margin: 0, marginBottom: "0.25rem" }}>
              {vault.name} Transactions
            </Text>
            <Text role="caption" as="p" style={{ margin: 0, color: "var(--muted)" }}>
              On-chain transaction activity for this vault
            </Text>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={sortedTransactions.length === 0}
              title={
                sortedTransactions.length === 0
                  ? "No transactions to export"
                  : "Export all filtered transactions as CSV"
              }
              aria-label="Export CSV"
              style={{
                background: "transparent",
                border: "1px solid var(--border)",
                color: "var(--text)",
                borderRadius: "var(--radius)",
                padding: "0.4rem 0.8rem",
                cursor: sortedTransactions.length === 0 ? "not-allowed" : "pointer",
                opacity: sortedTransactions.length === 0 ? 0.5 : 1,
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              Export CSV
            </button>
            {sortedTransactions.length === 0 && (
              <Text role="caption" as="span" style={{ color: "var(--muted)", fontSize: 12 }}>
                No transactions to export
              </Text>
            )}
          </div>
        </div>
        <div
          role="status"
          aria-live="polite"
          style={{
            marginTop: exportStatus ? "0.5rem" : 0,
            color: "var(--muted)",
            fontSize: 12,
            minHeight: exportStatus ? undefined : 0,
          }}
        >
          {exportStatus}
        </div>
      </div>

      {error && (
        <div role="alert" style={{ color: "var(--danger)", marginBottom: "1rem" }}>
          {error}
        </div>
      )}

      {totals.count > 0 && (
        <dl
          aria-label="Transaction totals"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "1.5rem",
            margin: "0 0 1rem",
            padding: "1rem 1.25rem",
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius)",
          }}
        >
          <div>
            <dt style={{ color: "var(--muted)", fontSize: 12 }}>Transactions</dt>
            <dd style={{ margin: 0, fontWeight: 600 }}>
              {totals.count} {totals.count === 1 ? "transaction" : "transactions"}
            </dd>
          </div>
          <div>
            <dt style={{ color: "var(--muted)", fontSize: 12 }}>Total amount</dt>
            <dd style={{ margin: 0, fontWeight: 600 }}>{formatUsdc(totals.totalAmount)} USDC</dd>
          </div>
          <div>
            <dt style={{ color: "var(--muted)", fontSize: 12 }}>Total fees</dt>
            <dd style={{ margin: 0, fontWeight: 600 }}>{formatUsdc(totals.totalFees)} USDC</dd>
          </div>
        </dl>
      )}

      {sortedTransactions.length === 0 ? (
        <div
          style={{
            textAlign: "center",
            padding: "3rem 1rem",
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius)",
          }}
        >
          <Text role="body" as="p" style={{ color: "var(--muted)", margin: 0 }}>
            {transactions.length === 0
              ? "No transactions found for this vault."
              : "No transactions match these filters."}
          </Text>
        </div>
      ) : (
        <>
          <SortLiveRegion message={sortAnnouncement} />
          <div
            style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius)",
              padding: "1.25rem",
              overflowX: "auto",
            }}
          >
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 560 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "var(--muted)", fontSize: 13 }}>
                  <SortableHeader
                    columnKey="type"
                    label="Event"
                    announcementLabel="event"
                    activeKey={sortKey}
                    dir={sortDir}
                    defaultDir="asc"
                    onSort={handleSort}
                  />
                  <SortableHeader
                    columnKey="timestamp"
                    label="When"
                    announcementLabel="when"
                    activeKey={sortKey}
                    dir={sortDir}
                    defaultDir="desc"
                    onSort={handleSort}
                  />
                  <SortableHeader
                    columnKey="amount"
                    label="Amount"
                    announcementLabel="amount"
                    activeKey={sortKey}
                    dir={sortDir}
                    defaultDir="asc"
                    align="right"
                    onSort={handleSort}
                  />
                  <th scope="col" style={{ padding: 8 }}>Hash</th>
                </tr>
              </thead>
              <tbody>
                {pagination.items.map((tx) => (
                  <tr
                    key={tx.id}
                    data-testid={`vault-tx-${tx.id}`}
                    style={{ borderTop: "1px solid var(--border)" }}
                  >
                    <td style={{ padding: 8, fontWeight: 600 }}>
                      {TX_LABELS[tx.type] ?? tx.type}
                    </td>
                    <td style={{ padding: 8, color: "var(--muted)", whiteSpace: "nowrap" }}>
                      {fmtDateTime(tx.timestamp)}
                    </td>
                    <td style={{ padding: 8, textAlign: "right", fontWeight: 600, whiteSpace: "nowrap" }}>
                      {tx.amount != null
                        ? `${formatUsdc(tx.rawAmount ?? tx.amount)} ${vault.currency}`
                        : "—"}
                    </td>
                    <td style={{ padding: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <Text
                          role="mono"
                          as="span"
                          style={{ color: "var(--muted)", fontSize: 11 }}
                        >
                          {truncateMiddle(tx.hash, 8, 6)}
                        </Text>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(tx.hash).catch(() => {});
                          }}
                          title="Copy hash"
                          aria-label="Copy hash"
                          style={{
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            color: "var(--muted)",
                            padding: "0 4px",
                            fontSize: 13,
                            lineHeight: 1,
                          }}
                        >
                          ⎘
                        </button>
                        {(() => {
                          const txUrl = getExplorerTxUrl(tx.hash, network);
                          return txUrl ? (
                            <a
                              href={txUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="View transaction in explorer"
                              style={{ color: "var(--accent)", fontSize: 11 }}
                            >
                              ↗
                            </a>
                          ) : null;
                        })()}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div
            style={{
              marginTop: 24,
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: pagination.pageCount > 1 ? "space-between" : "flex-end",
              gap: "1rem",
            }}
          >
            {pagination.pageCount > 1 && (
              <Pagination
                pagination={pagination}
                onPageChange={goToPage}
                ariaLabel="Vault transaction pagination"
              />
            )}
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <label
                htmlFor={pageSizeSelectId}
                style={{ color: "var(--muted)", fontSize: 13 }}
              >
                Page size
              </label>
              <select
                id={pageSizeSelectId}
                value={pageSize}
                onChange={(event) => handlePageSizeChange(Number(event.target.value))}
                style={{
                  background: "var(--surface)",
                  color: "var(--text)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius)",
                  padding: "0.4rem 0.65rem",
                  fontSize: 13,
                }}
              >
                {VAULT_TRANSACTIONS_PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size} per page
                  </option>
                ))}
              </select>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
