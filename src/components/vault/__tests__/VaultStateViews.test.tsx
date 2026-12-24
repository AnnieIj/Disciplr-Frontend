import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import {
  LoadingView,
  EmptyState,
  InvalidIdView,
  NotFoundView,
  MalformedView,
  ErrorView,
} from "../VaultStateViews";

describe("VaultStateViews", () => {
  describe("LoadingView", () => {
    it("renders the loading skeleton", () => {
      render(<LoadingView />);
      const skeleton = screen.getByTestId("vault-detail-loading");
      expect(skeleton).toBeInTheDocument();
      expect(skeleton).toHaveClass("vault-loading-skeleton");
    });
  });

  describe("EmptyState", () => {
    it("renders heading, body content, and back link to /vaults", () => {
      render(
        <MemoryRouter>
          <EmptyState title="Nothing here">
            <p>Some details</p>
          </EmptyState>
        </MemoryRouter>
      );

      expect(
        screen.getByRole("heading", { level: 2, name: "Nothing here" })
      ).toBeInTheDocument();
      expect(screen.getByText("Some details")).toBeInTheDocument();

      const link = screen.getByRole("link", { name: /back to vaults/i });
      expect(link).toHaveAttribute("href", "/vaults");
    });
  });

  describe("InvalidIdView", () => {
    it("renders heading, invalid id message, and back link", () => {
      render(
        <MemoryRouter>
          <InvalidIdView id="bad-id" />
        </MemoryRouter>
      );

      expect(
        screen.getByRole("heading", { level: 2, name: "Invalid vault identifier" })
      ).toBeInTheDocument();
      expect(screen.getByText(/bad-id/)).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: /back to vaults/i })
      ).toHaveAttribute("href", "/vaults");
    });

    it("renders id as plain text without HTML injection", () => {
      const xssPayload = '<img src=x onerror=alert(1)>';
      const { container } = render(
        <MemoryRouter>
          <InvalidIdView id={xssPayload} />
        </MemoryRouter>
      );

      expect(container.querySelector("img")).toBeNull();
      expect(
        screen.getByText((content) => content.includes(xssPayload))
      ).toBeInTheDocument();
    });
  });

  describe("NotFoundView", () => {
    it("renders heading, vault id, and links back to /vaults", () => {
      render(
        <MemoryRouter>
          <NotFoundView id="vault-123" />
        </MemoryRouter>
      );

      expect(
        screen.getByRole("heading", { level: 2, name: "Vault not found" })
      ).toBeInTheDocument();
      expect(screen.getByText(/vault-123/)).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: /back to vaults/i })
      ).toHaveAttribute("href", "/vaults");
    });

    it("renders id as plain text without HTML injection", () => {
      const xssPayload = "<img>";
      const { container } = render(
        <MemoryRouter>
          <NotFoundView id={xssPayload} />
        </MemoryRouter>
      );

      expect(container.querySelector("img")).toBeNull();
      expect(screen.getByText(/<img>/)).toBeInTheDocument();
    });
  });

  describe("MalformedView", () => {
    it("renders heading, alert, diagnostic issues, and invokes onRetry on click", () => {
      const onRetry = vi.fn();
      const issues = ["ERR_MISSING_OWNER", "ERR_INVALID_BALANCE"];

      render(
        <MemoryRouter>
          <MalformedView issues={issues} onRetry={onRetry} />
        </MemoryRouter>
      );

      expect(
        screen.getByRole("heading", {
          level: 2,
          name: "Vault data could not be verified",
        })
      ).toBeInTheDocument();
      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.getByText("ERR_MISSING_OWNER")).toBeInTheDocument();
      expect(screen.getByText("ERR_INVALID_BALANCE")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      expect(onRetry).toHaveBeenCalledTimes(1);
    });
  });

  describe("ErrorView", () => {
    it("renders heading, vault id, and invokes onRetry exactly once per click", () => {
      const onRetry = vi.fn();

      render(
        <MemoryRouter>
          <ErrorView id="vault-999" onRetry={onRetry} />
        </MemoryRouter>
      );

      expect(
        screen.getByRole("heading", { level: 2, name: "Failed to load vault" })
      ).toBeInTheDocument();
      expect(screen.getByText(/vault-999/)).toBeInTheDocument();

      const retryButton = screen.getByRole("button", { name: "Retry" });
      fireEvent.click(retryButton);
      expect(onRetry).toHaveBeenCalledTimes(1);

      fireEvent.click(retryButton);
      expect(onRetry).toHaveBeenCalledTimes(2);
    });
  });
});
