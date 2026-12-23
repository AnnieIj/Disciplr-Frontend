import { useCallback } from 'react';
import { useT, type MessageKey } from '../i18n';
import type { ValidationIssue } from '../utils/vaultValidation';

/**
 * Returns a callback that translates a typed {@link ValidationIssue} into a
 * localized string using the active locale catalog.
 */
export function useValidationMessage() {
  const t = useT();

  return useCallback(
    (issue?: ValidationIssue): string | undefined => {
      if (!issue) return undefined;
      return t(`createVault.validation.${issue.code}` as MessageKey, issue.params);
    },
    [t],
  );
}
