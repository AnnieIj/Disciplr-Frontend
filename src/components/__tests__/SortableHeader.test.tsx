import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  SortableHeader,
  SortLiveRegion,
  formatSortAnnouncement,
} from "../SortableHeader";

describe("SortableHeader", () => {
  it('sets scope="col" and aria-sort="none" when inactive, and applies defaultDir on click', () => {
    const onSort = vi.fn();

    render(
      <table>
        <thead>
          <tr>
            <SortableHeader
              columnKey="amount"
              label="Amount (USDC)"
              announcementLabel="amount"
              activeKey="timestamp"
              dir="desc"
              defaultDir="asc"
              onSort={onSort}
            />
          </tr>
        </thead>
      </table>,
    );

    const th = screen.getByRole("columnheader", { name: /Amount \(USDC\)/i });
    expect(th).toHaveAttribute("scope", "col");
    expect(th).toHaveAttribute("aria-sort", "none");

    fireEvent.click(screen.getByRole("button", { name: /Amount \(USDC\)/i }));
    expect(onSort).toHaveBeenCalledWith("amount", "asc", "amount");
  });

  it('sets aria-sort="ascending" when active ascending and flips to descending on click', () => {
    const onSort = vi.fn();

    render(
      <table>
        <thead>
          <tr>
            <SortableHeader
              columnKey="amount"
              label="Amount"
              activeKey="amount"
              dir="asc"
              onSort={onSort}
            />
          </tr>
        </thead>
      </table>,
    );

    const th = screen.getByRole("columnheader", { name: /Amount/i });
    expect(th).toHaveAttribute("aria-sort", "ascending");

    fireEvent.click(screen.getByRole("button", { name: /Amount/i }));
    expect(onSort).toHaveBeenCalledWith("amount", "desc", "Amount");
  });

  it('sets aria-sort="descending" when active descending and flips to ascending on click', () => {
    const onSort = vi.fn();

    render(
      <table>
        <thead>
          <tr>
            <SortableHeader
              columnKey="timestamp"
              label="When"
              activeKey="timestamp"
              dir="desc"
              defaultDir="desc"
              onSort={onSort}
            />
          </tr>
        </thead>
      </table>,
    );

    const th = screen.getByRole("columnheader", { name: /When/i });
    expect(th).toHaveAttribute("aria-sort", "descending");

    fireEvent.click(screen.getByRole("button", { name: /When/i }));
    expect(onSort).toHaveBeenCalledWith("timestamp", "asc", "When");
  });

  it("formats and renders polite live-region announcements", () => {
    const message = formatSortAnnouncement("Amount", "desc");
    expect(message).toBe("Sorted by amount, descending");

    render(<SortLiveRegion message={message} />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("Sorted by amount, descending");
  });
});
