import { useT } from "../../i18n";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Text } from "../Text";
import "./vaultDetail.css";

export function LoadingView() {
  const t = useT();
  return (
    <div className="vault-detail-container">
      <div
        data-testid="vault-detail-loading"
        aria-label={t("vault.detail.loading")}
        className="vault-loading-skeleton"
      />
    </div>
  );
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <div className="vault-empty-state">
      <Text role="title" as="h2" className="vault-empty-state__title">
        {title}
      </Text>
      <div className="vault-empty-state__body">{children}</div>
      <Link to="/vaults" className="vault-empty-state__link">
        {t("vault.detail.back")}
      </Link>
    </div>
  );
}

export function InvalidIdView({ id }: { id: string }) {
  const t = useT();
  return (
    <EmptyState title={t("vault.detail.invalidId")}>
      <Text role="body" as="p" className="vault-empty-state__text">
        {t("vault.detail.invalidIdBody", { id })}
      </Text>
      <Text role="caption" as="p" className="vault-empty-state__text">
        {t("vault.detail.checkLink")}
      </Text>
    </EmptyState>
  );
}

export function NotFoundView({ id }: { id: string }) {
  const t = useT();
  return (
    <EmptyState title={t("vault.detail.notFound")}>
      <Text role="body" as="p" className="vault-empty-state__text">
        {t("vault.detail.notFoundBody", { id })}
      </Text>
    </EmptyState>
  );
}

export function MalformedView({
  issues,
  onRetry,
}: {
  issues: string[];
  onRetry: () => void;
}) {
  const t = useT();
  return (
    <EmptyState title={t("vault.detail.malformed")}>
      <div role="alert" className="vault-empty-state__alert">
        {t("vault.detail.validationFailed")}
        {issues.length > 0 && (
          <ul className="vault-empty-state__issues">
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        )}
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="vault-btn vault-btn--mt"
      >
        {t("vault.detail.retry")}
      </button>
    </EmptyState>
  );
}

export function ErrorView({
  id,
  onRetry,
}: {
  id: string;
  onRetry: () => void;
}) {
  const t = useT();
  return (
    <EmptyState title={t("vault.detail.loadFailed")}>
      <Text role="body" as="p" className="vault-empty-state__text">
        {t("vault.detail.loadFailedBody", { id })}
      </Text>
      <button type="button" onClick={onRetry} className="vault-btn">
        {t("vault.detail.retry")}
      </button>
    </EmptyState>
  );
}
