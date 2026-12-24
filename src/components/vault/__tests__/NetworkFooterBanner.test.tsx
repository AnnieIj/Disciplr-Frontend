import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { NetworkFooterBanner } from "../NetworkFooterBanner";

const SAMPLE_CONTRACT = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM";

describe("NetworkFooterBanner", () => {
  it("uses vault-network-banner--mainnet class and label for PUBLIC", () => {
    render(
      <NetworkFooterBanner network="PUBLIC" contractAddress={SAMPLE_CONTRACT} />
    );

    const footer = screen.getByRole("contentinfo");
    expect(footer).toHaveClass("vault-network-banner");
    expect(footer).toHaveClass("vault-network-banner--mainnet");
    expect(footer).not.toHaveClass("vault-network-banner--testnet");

    expect(screen.getByText("Mainnet")).toBeInTheDocument();
  });

  it("uses vault-network-banner--testnet class for TESTNET and non-PUBLIC networks", () => {
    const { rerender } = render(
      <NetworkFooterBanner network="TESTNET" contractAddress={SAMPLE_CONTRACT} />
    );

    const footer = screen.getByRole("contentinfo");
    expect(footer).toHaveClass("vault-network-banner--testnet");
    expect(footer).not.toHaveClass("vault-network-banner--mainnet");
    expect(screen.getByText("Testnet")).toBeInTheDocument();

    rerender(
      <NetworkFooterBanner network={null} contractAddress={SAMPLE_CONTRACT} />
    );
    expect(footer).toHaveClass("vault-network-banner--testnet");

    rerender(
      <NetworkFooterBanner
        network={undefined}
        contractAddress={SAMPLE_CONTRACT}
      />
    );
    expect(footer).toHaveClass("vault-network-banner--testnet");
  });

  it("renders contract address and explorer link when contractAddress is provided", () => {
    render(
      <NetworkFooterBanner network="TESTNET" contractAddress={SAMPLE_CONTRACT} />
    );

    expect(screen.getByText(SAMPLE_CONTRACT)).toBeInTheDocument();

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link.getAttribute("href")).toContain(SAMPLE_CONTRACT);
  });

  it("omits explorer link and contract address when contractAddress is empty", () => {
    render(<NetworkFooterBanner network="TESTNET" contractAddress="" />);

    expect(screen.queryByRole("link")).toBeNull();
  });
});
