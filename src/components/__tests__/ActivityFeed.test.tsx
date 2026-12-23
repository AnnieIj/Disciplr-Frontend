import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ActivityFeed from "../ActivityFeed";
import { LocaleProvider } from "../../i18n";
import type { FormattedActivity } from "../../utils/dashboard";

const activity = (type: string, id: string): FormattedActivity =>
  ({
    id,
    type,
    vault: "Alpha vault",
    timestamp: "2026-01-01T00:00:00.000Z",
    relativeTime: "1d ago",
  }) as FormattedActivity;

afterEach(cleanup);

describe("ActivityFeed", () => {
  it("renders English heading and labels by default", () => {
    render(
      <ActivityFeed
        activity={[
          activity("created", "1"),
          activity("validated", "2"),
          activity("released", "3"),
          activity("redirected", "4"),
        ]}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Recent Activity" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Vault created/)).toBeInTheDocument();
    expect(screen.getByText(/Milestone validated/)).toBeInTheDocument();
    expect(screen.getByText(/Funds released/)).toBeInTheDocument();
    expect(screen.getByText(/Funds redirected/)).toBeInTheDocument();
  });

  it("renders Spanish heading and activity labels under the es locale", () => {
    render(
      <LocaleProvider initialLocale="es">
        <ActivityFeed
          activity={[
            activity("created", "1"),
            activity("validated", "2"),
            activity("released", "3"),
            activity("redirected", "4"),
          ]}
        />
      </LocaleProvider>,
    );

    expect(
      screen.getByRole("heading", { name: "Actividad Reciente" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Bóveda creada/)).toBeInTheDocument();
    expect(screen.getByText(/Hito validado/)).toBeInTheDocument();
    expect(screen.getByText(/Fondos liberados/)).toBeInTheDocument();
    expect(screen.getByText(/Fondos redirigidos/)).toBeInTheDocument();
  });

  it("renders the fallback label for a hostile activity type", () => {
    render(
      <LocaleProvider initialLocale="es">
        <ActivityFeed activity={[activity("__proto__", "1")]} />
      </LocaleProvider>,
    );

    expect(screen.getByText(/Actividad de la bóveda/)).toBeInTheDocument();
  });
});
