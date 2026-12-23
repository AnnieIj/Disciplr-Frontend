import { describe, expect, it } from "vitest";
import {
  DEFAULT_TRANSACTIONS_QUERY,
  parseTransactionsQuery,
  parseTxStatus,
  parseTxType,
} from "../transactionsQuery";

describe("parseTransactionsQuery", () => {
  it("uses defaults for empty and invalid values", () => {
    expect(parseTransactionsQuery(new URLSearchParams())).toEqual(
      DEFAULT_TRANSACTIONS_QUERY,
    );
    expect(
      parseTransactionsQuery(
        new URLSearchParams("type=bogus&status=unknown&sort=hash&dir=sideways&page=-2"),
      ),
    ).toEqual(DEFAULT_TRANSACTIONS_QUERY);
  });

  it("parses supported filters, sort options, and page", () => {
    expect(
      parseTransactionsQuery(
        new URLSearchParams("type=release&status=pending&sort=amount&dir=asc&page=3"),
      ),
    ).toEqual({
      type: "release",
      status: "pending",
      sort: "amount",
      dir: "asc",
      page: 3,
    });
  });
});

describe("parseTxType and parseTxStatus", () => {
  it("returns valid types and falls back to all for invalid or missing values", () => {
    expect(parseTxType("release")).toBe("release");
    expect(parseTxType("redirect")).toBe("redirect");
    expect(parseTxType("all")).toBe("all");
    expect(parseTxType("bogus")).toBe("all");
    expect(parseTxType(null)).toBe("all");
  });

  it("returns valid statuses and falls back to all for invalid or missing values", () => {
    expect(parseTxStatus("confirmed")).toBe("confirmed");
    expect(parseTxStatus("pending")).toBe("pending");
    expect(parseTxStatus("failed")).toBe("failed");
    expect(parseTxStatus("all")).toBe("all");
    expect(parseTxStatus("bogus")).toBe("all");
    expect(parseTxStatus(null)).toBe("all");
  });
});
