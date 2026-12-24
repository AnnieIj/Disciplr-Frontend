import { ChevronLeft, ChevronRight } from "lucide-react";
import { useId, useState } from "react";
import type { PaginationResult } from "@/utils/paginate";
import { FULL_PAGE_LIST_LIMIT, getPageControls } from "@/utils/paginationWindow";
import { useT } from "../i18n";

interface PaginationProps {
  pagination: Pick<
    PaginationResult<unknown>,
    "currentPage" | "pageCount" | "totalItems"
  >;
  onPageChange: (page: number) => void;
  ariaLabel?: string;
  className?: string;
  /**
   * Offers a "Jump to page" field once the dataset is large enough to be
   * windowed (more than `FULL_PAGE_LIST_LIMIT` pages). Off by default: small
   * lists keep the exact same markup as before. Without it, landing on a page in
   * the middle of a windowed range takes one click per page.
   */
  showJumpToPage?: boolean;
}

export function Pagination({
  pagination,
  onPageChange,
  ariaLabel,
  className = "",
  showJumpToPage = false,
}: PaginationProps) {
  const t = useT();
  const { currentPage, pageCount, totalItems } = pagination;
  const isFirstPage = currentPage <= 1;
  const isLastPage = currentPage >= pageCount;
  const pages = getPageControls(currentPage, pageCount);

  const jumpInputId = `${useId()}-jump-page`;
  const jumpErrorId = `${jumpInputId}-error`;
  const [jumpValue, setJumpValue] = useState("");
  const [jumpError, setJumpError] = useState<string | null>(null);
  const showJumpToPageControl =
    showJumpToPage && pageCount > FULL_PAGE_LIST_LIMIT;

  const handleJumpSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const requested = Number(jumpValue.trim());

    if (
      !Number.isInteger(requested) ||
      requested < 1 ||
      requested > pageCount
    ) {
      setJumpError(t("pagination.invalidPageRange", { pageCount }));
      return;
    }

    setJumpError(null);
    setJumpValue("");
    if (requested !== currentPage) {
      onPageChange(requested);
    }
  };

  return (
    <nav
      aria-label={ariaLabel ?? t("pagination.ariaLabel")}
      className={`flex flex-col items-center justify-center gap-3 ${className}`}
    >
      <p className="text-sm text-[var(--muted)]" aria-live="polite">
        {t("pagination.pageStatus", { currentPage, pageCount })}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          disabled={isFirstPage}
          onClick={() => onPageChange(currentPage - 1)}
          className="inline-flex items-center gap-1 rounded bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={t("pagination.goPreviousPage")}
        >
          <ChevronLeft aria-hidden="true" size={16} />
          {t("pagination.previous")}
        </button>

        <div className="flex flex-wrap justify-center gap-1">
          {pages.map((page, index) =>
            page === "ellipsis" ? (
              <span
                key={`ellipsis-${index}`}
                className="inline-flex h-9 min-w-9 items-center justify-center rounded px-3 text-sm text-[var(--muted)]"
                aria-hidden="true"
              >
                …
              </span>
            ) : (
              <button
                key={page}
                type="button"
                onClick={() => onPageChange(page)}
                aria-label={t("pagination.goToPage", { page })}
                aria-current={page === currentPage ? "page" : undefined}
                className={`h-9 min-w-9 rounded px-3 text-sm font-medium ${
                  page === currentPage
                    ? "bg-[var(--accent)] text-[var(--bg)]"
                    : "bg-[var(--surface)] text-[var(--text)] ring-1 ring-[var(--border)] hover:bg-[var(--surface-raised)]"
                }`}
              >
                {page}
              </button>
            ),
          )}
        </div>

        <button
          type="button"
          disabled={isLastPage}
          onClick={() => onPageChange(currentPage + 1)}
          className="inline-flex items-center gap-1 rounded bg-[var(--accent)] px-3 py-2 text-sm text-[var(--bg)] disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={t("pagination.goNextPage")}
        >
          {t("pagination.next")}
          <ChevronRight aria-hidden="true" size={16} />
        </button>
      </div>

      {/*
       * `noValidate`: native constraint validation would otherwise block the
       * submit for out-of-range input and show a browser tooltip instead of our
       * own screen-reader-announced error, leaving the handler unreachable.
       */}
      {showJumpToPageControl && (
        <form
          className="flex flex-wrap items-center justify-center gap-2"
          noValidate
          onSubmit={handleJumpSubmit}
        >
          <label className="text-sm text-[var(--muted)]" htmlFor={jumpInputId}>
            {t("pagination.jumpToPage")}
          </label>
          <input
            id={jumpInputId}
            type="number"
            min={1}
            max={pageCount}
            inputMode="numeric"
            value={jumpValue}
            onChange={(event) => {
              setJumpValue(event.target.value);
              setJumpError(null);
            }}
            aria-invalid={jumpError ? true : undefined}
            aria-describedby={jumpError ? jumpErrorId : undefined}
            className="h-9 w-20 rounded bg-[var(--surface)] px-2 text-sm text-[var(--text)] ring-1 ring-[var(--border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-color)]"
          />
          <button
            type="submit"
            className="h-9 rounded bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)] ring-1 ring-[var(--border)] hover:bg-[var(--surface-raised)]"
          >
            {t("pagination.go")}
          </button>
          {jumpError && (
            <p
              id={jumpErrorId}
              role="alert"
              className="w-full text-center text-sm text-red-600"
            >
              {jumpError}
            </p>
          )}
        </form>
      )}

      <span className="sr-only">
        {t("pagination.totalItems", { count: totalItems })}
      </span>
    </nav>
  );
}
