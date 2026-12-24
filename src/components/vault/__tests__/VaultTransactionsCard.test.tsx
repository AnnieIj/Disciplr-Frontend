import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import type { WalletNetwork } from "../../../context/WalletContext";
import type { TxType, Vault, VaultTransaction } from "../../../types/vault";
import { formatDateTime } from "../../../utils/format";
import { truncateMiddle } from "../../../utils/truncate";
import { VaultTransactionsCard } from "../VaultTransactionsCard";

const VALID_HASH_1 = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90";
const VALID_HASH_2 = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";
const SHORT_VALID_HASH = "abcd1234ef56";

function makeVault(
  transactions: VaultTransaction[],
  overrides: Partial<Vault> = {},
): Vault {
  return {
    id: "vault-42",
    name: "Alpha Vault",
    status: "active",
    amount: 1000,
    currency: "USDC",
    createdAt: "2026-01-01T00:00:00.000Z",
    deadline: "2026-12-31T00:00:00.000Z",
    creatorAddress: "GBVZ3KQKM4XNQPBEZMXPOLKQKM4XNQPBEZMXPOLKQK7L",
    verifierAddress: "GVERIF3KQKM4XNQPBEZMXPOLKQKM4XNQPBEZMXPOLKQK",
    successAddress: "GSUCC3KQKM4XNQPBEZMXPOLKQKM4XNQPBEZMXPOLKQK",
    failureAddress: "GFAIL3KQKM4XNQPBEZMXPOLKQKM4XNQPBEZMXPOLKQK",
    contractAddress: "GCONT3KQKM4XNQPBEZMXPOLKQKM4XNQPBEZMXPOLKQK",
    milestones: [],
    transactions,
    ...overrides,
  };
}

function renderCard(vault: Vault, network: WalletNetwork | null = "TESTNET") {
  return render(
    <MemoryRouter>
      <VaultTransactionsCard vault={vault} network={network} />
    </MemoryRouter>,
  );
}

const MIXED_TRANSACTIONS: VaultTransaction[] = [
  {
    id: "tx-create",
    type: "create",
    hash: VALID_HASH_1,
    timestamp: "2026-01-02T10:00:00.000Z",
    amount: 1000,
  },
  {
    id: "tx-validate",
    type: "validate",
    hash: VALID_HASH_2,
    timestamp: "2026-01-03T11:30:00.000Z",
  },
  {
    id: "tx-release",
    type: "release",
    hash: "11223344556677889900aabbccddeeff",
    timestamp: "2026-01-04T12:00:00.000Z",
    amount: 500,
  },
  {
    id: "tx-redirect",
    type: "redirect",
    hash: "ffeeddccbbaa00998877665544332211",
    timestamp: "2026-01-05T13:15:00.000Z",
    amount: 250.5,
  },
  {
    id: "tx-unknown",
    type: "unknown",
    hash: SHORT_VALID_HASH,
    timestamp: "2026-01-06T14:45:00.000Z",
    amount: 0,
  },
];

describe("VaultTransactionsCard", () => {
  it("maps every transaction type to its label, including unknown without crashing", () => {
    renderCard(makeVault(MIXED_TRANSACTIONS));

    expect(screen.getByText("Vault Created")).toBeInTheDocument();
    expect(screen.getByText("Milestone Validated")).toBeInTheDocument();
    expect(screen.getByText("Funds Released")).toBeInTheDocument();
    expect(screen.getByText("Funds Redirected")).toBeInTheDocument();
    expect(screen.getByText("Unknown Transaction")).toBeInTheDocument();
  });

  it("falls back to the raw type without crashing for an unrecognized runtime type", () => {
    const vault = makeVault([
      {
        id: "tx-custom",
        type: "unexpected_event" as TxType,
        hash: VALID_HASH_1,
        timestamp: "2026-01-07T09:00:00.000Z",
      },
    ]);

    renderCard(vault);

    expect(screen.getByText("unexpected_event")).toBeInTheDocument();
  });

  it("links hashes to the testnet explorer with rel containing noopener for TESTNET and null networks", () => {
    const vault = makeVault([
      {
        id: "tx-1",
        type: "create",
        hash: VALID_HASH_1,
        timestamp: "2026-01-02T10:00:00.000Z",
        amount: 100,
      },
    ]);

    const { rerender } = renderCard(vault, "TESTNET");
    let link = screen.getByRole("link", { name: "↗" });
    expect(link).toHaveAttribute(
      "href",
      `https://stellar.expert/explorer/testnet/tx/${VALID_HASH_1}`,
    );
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toContain("noopener");

    rerender(
      <MemoryRouter>
        <VaultTransactionsCard vault={vault} network={null} />
      </MemoryRouter>,
    );
    link = screen.getByRole("link", { name: "↗" });
    expect(link).toHaveAttribute(
      "href",
      `https://stellar.expert/explorer/testnet/tx/${VALID_HASH_1}`,
    );
    expect(link.getAttribute("rel")).toContain("noopener");
  });

  it("links hashes to the public explorer with rel containing noopener for PUBLIC network", () => {
    const vault = makeVault([
      {
        id: "tx-1",
        type: "release",
        hash: VALID_HASH_2,
        timestamp: "2026-01-02T10:00:00.000Z",
        amount: 250,
      },
    ]);

    renderCard(vault, "PUBLIC");

    const link = screen.getByRole("link", { name: "↗" });
    expect(link).toHaveAttribute(
      "href",
      `https://stellar.expert/explorer/public/tx/${VALID_HASH_2}`,
    );
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
  });

  it.each(["", "short", "../../x", "abc def 1234"])(
    "renders no explorer link for invalid hash %j",
    (invalidHash) => {
      const vault = makeVault([
        {
          id: "tx-invalid",
          type: "create",
          hash: invalidHash,
          timestamp: "2026-01-02T10:00:00.000Z",
          amount: 10,
        },
      ]);

      const { container } = renderCard(vault, "PUBLIC");

      expect(screen.queryByRole("link", { name: "↗" })).not.toBeInTheDocument();
      expect(
        container.querySelector(".vault-tx-row__explorer-link"),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("link", { name: "View all" })).toHaveAttribute(
        "href",
        "/vaults/vault-42/transactions",
      );
    },
  );

  it("truncates long hashes with truncateMiddle(hash, 8, 6) and preserves short hashes", () => {
    const vault = makeVault([
      {
        id: "tx-long",
        type: "create",
        hash: VALID_HASH_1,
        timestamp: "2026-01-02T10:00:00.000Z",
      },
      {
        id: "tx-short",
        type: "validate",
        hash: SHORT_VALID_HASH,
        timestamp: "2026-01-03T10:00:00.000Z",
      },
    ]);

    renderCard(vault);

    expect(
      screen.getByText(truncateMiddle(VALID_HASH_1, 8, 6)),
    ).toBeInTheDocument();
    expect(screen.getByText(SHORT_VALID_HASH)).toBeInTheDocument();
  });

  it("links View all to /vaults/<id>/transactions", () => {
    renderCard(makeVault(MIXED_TRANSACTIONS, { id: "alpha-99" }));

    expect(screen.getByRole("link", { name: "View all" })).toHaveAttribute(
      "href",
      "/vaults/alpha-99/transactions",
    );
  });

  it("keeps 7 decimals for a 0.0000001 transaction and formats timestamps", () => {
    const timestamp = "2026-06-18T12:00:00.000Z";
    const vault = makeVault([
      {
        id: "tx-dust",
        type: "release",
        hash: VALID_HASH_1,
        timestamp,
        amount: 0.0000001,
      },
      {
        id: "tx-no-amount",
        type: "validate",
        hash: VALID_HASH_2,
        timestamp: "2026-06-19T12:00:00.000Z",
      },
    ]);

    const { container } = renderCard(vault);

    expect(screen.getByText("0.0000001 USDC")).toBeInTheDocument();
    expect(screen.getByText(formatDateTime(timestamp))).toBeInTheDocument();
    expect(container.querySelectorAll(".vault-tx-row__amount")).toHaveLength(1);
  });

  it("renders the empty state without crashing when there are no transactions", () => {
    const { container } = renderCard(makeVault([]));

    expect(screen.getByText("Transaction History")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View all" })).toHaveAttribute(
      "href",
      "/vaults/vault-42/transactions",
    );
    expect(container.querySelectorAll(".vault-tx-row")).toHaveLength(0);
    expect(screen.queryByRole("link", { name: "↗" })).not.toBeInTheDocument();
  });
});
