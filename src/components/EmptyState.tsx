import React from 'react';
import { useT } from '../i18n';

export interface EmptyStateAction {
  label: string;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  type?: 'button' | 'submit' | 'reset';
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title?: string;
  message?: string;
  description?: string;
  action?: EmptyStateAction;
  className?: string;
}

/**
 * Render a placeholder state with an optional icon, title, description, and call-to-action button.
 * The call-to-action button explicitly enforces type="button" by default to prevent unintended form submissions.
 *
 * @param props - Configuration properties for the empty state display.
 * @returns React component representing the empty state view.
 */
export function EmptyState({ icon, title, message, description, action, className = '' }: EmptyStateProps) {
  const t = useT();
  const containerClass = `empty-state ${className}`.trim();
  const actionType = action?.type ?? 'button';
  const displayTitle = title ?? t('common.emptyStateTitle');
  const displayDescription =
    description ?? message ?? (title === undefined ? t('common.emptyStateDescription') : undefined);

  return (
    <div className={containerClass} role="status">
      {icon && <div className="empty-state-icon" aria-hidden="true">{icon}</div>}
      <h3 className="empty-state-title">{displayTitle}</h3>
      {displayDescription && <p className="empty-state-description">{displayDescription}</p>}
      {action && (
        <button
          type={actionType}
          className={`empty-state-action ${action.className ?? ''}`.trim()}
          onClick={action.onClick}
          disabled={action.disabled}
          aria-label={action.ariaLabel}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
