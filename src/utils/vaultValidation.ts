export interface CreateVaultFormValues {
  name: string;
  amount: string;
  deadline: string;
  successAddress: string;
  failureAddress: string;
  verifierAddress: string;
  milestones?: CreateVaultMilestoneInput[];
  milestoneTitle?: string;
  milestoneCriteria?: string;
}

export interface CreateVaultMilestoneInput {
  title: string;
  criteria: string;
}

export const VALIDATION_CODES = [
  "name.required",
  "name.controlCharacters",
  "name.length",
  "amount.invalid",
  "deadline.inPast",
  "address.invalid",
  "address.contractNotSupported",
  "failureAddress.sameAsSuccess",
  "verifier.required",
  "verifier.isCreator",
  "verifier.sameAsSuccess",
  "verifier.sameAsFailure",
  "milestones.required",
  "milestone.title.required",
  "milestone.title.unique",
  "milestone.title.tooLong",
  "milestone.criteria.required",
  "milestone.criteria.tooLong",
] as const;

export type ValidationCode = (typeof VALIDATION_CODES)[number];

export interface ValidationIssue {
  code: ValidationCode;
  params?: Record<string, string | number>;
}

export interface CreateVaultMilestoneRowErrors {
  title?: ValidationIssue;
  criteria?: ValidationIssue;
}

export interface CreateVaultMilestoneErrors {
  form?: ValidationIssue;
  rows?: CreateVaultMilestoneRowErrors[];
}

type CreateVaultFieldName = Exclude<
  keyof CreateVaultFormValues,
  "milestones"
>;

export type CreateVaultErrors = Partial<
  Record<CreateVaultFieldName, ValidationIssue>
>
 & {
  milestones?: CreateVaultMilestoneErrors;
};

type CreateVaultValidationValues = Omit<
  CreateVaultFormValues,
  "name" | "verifierAddress"
> &
  Partial<Pick<CreateVaultFormValues, "name" | "verifierAddress">>;

const USCC_AMOUNT = /^(?:0|[1-9]\d*)(?:\.\d{1,7})?$/;

export const MILESTONE_TITLE_MAX = 100;
export const MILESTONE_CRITERIA_MAX = 500;
export const VAULT_NAME_MIN = 3;
export const VAULT_NAME_MAX = 80;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/;

import { isValidStellarAddress, isAccountAddress } from './stellarAddress';
import { isApiEnabled } from '../services/api';
export { isValidStellarAddress, isAccountAddress };


export function isValidUsdcAmount(amount: string): boolean {
  const normalized = amount.trim();
  if (!USCC_AMOUNT.test(normalized)) return false;
  return Number(normalized) > 0;
}

export function isFutureDeadline(deadline: string, now = new Date()): boolean {
  const timestamp = new Date(deadline).getTime();
  return Number.isFinite(timestamp) && timestamp > now.getTime();
}

/**
 * Validates an array of milestone inputs.
 * Returns undefined when all milestones are valid.
 * Returns a CreateVaultMilestoneErrors object when validation fails.
 */
export function validateMilestones(
  milestones: CreateVaultMilestoneInput[] | undefined,
): CreateVaultMilestoneErrors | undefined {
  if (!milestones || milestones.length === 0) {
    return { form: { code: "milestones.required" } };
  }

  // Check for duplicate titles (case-insensitive)
  const normalizedTitles = milestones.map((m) => m.title.trim().toLowerCase());
  const titleCounts: Record<string, number> = {};
  for (const t of normalizedTitles) {
    titleCounts[t] = (titleCounts[t] ?? 0) + 1;
  }
  const hasDuplicates = Object.values(titleCounts).some((count) => count > 1);

  const rowErrors: CreateVaultMilestoneRowErrors[] = milestones.map((m, i) => {
    const rowError: CreateVaultMilestoneRowErrors = {};

    if (hasDuplicates && titleCounts[normalizedTitles[i]] > 1) {
      rowError.title = { code: "milestone.title.unique" };
    } else if (!m.title.trim()) {
      rowError.title = { code: "milestone.title.required" };
    }

    if (!m.criteria.trim()) {
      rowError.criteria = { code: "milestone.criteria.required" };
    }

    return rowError;
  });

  const anyRowErrors = rowErrors.some(
    (r) => r.title !== undefined || r.criteria !== undefined,
  );
  if (anyRowErrors) {
    return { rows: rowErrors };
  }

  return undefined;
}

export function validateCreateVault(
  values: CreateVaultValidationValues,
  now = new Date(),
  creatorAddress?: string | null,
): CreateVaultErrors {
  const errors: CreateVaultErrors = {};
  const rawName = values.name ?? "";
  const name = rawName.trim();
  const successAddress = values.successAddress.trim();
  const failureAddress = values.failureAddress.trim();
  const verifierAddress = values.verifierAddress?.trim() ?? "";

  if (!name) {
    errors.name = { code: "name.required" };
  } else if (CONTROL_CHARACTERS.test(rawName)) {
    errors.name = { code: "name.controlCharacters" };
  } else if (name.length < VAULT_NAME_MIN || name.length > VAULT_NAME_MAX) {
    errors.name = {
      code: "name.length",
      params: { min: VAULT_NAME_MIN, max: VAULT_NAME_MAX },
    };
  }

  if (!isValidUsdcAmount(values.amount)) {
    errors.amount = { code: "amount.invalid" };
  }

  if (!isFutureDeadline(values.deadline, now)) {
    errors.deadline = { code: "deadline.inPast" };
  }

  if (isApiEnabled()) {
    if (!isValidStellarAddress(successAddress)) {
      errors.successAddress = { code: "address.invalid" };
    } else if (!isAccountAddress(successAddress)) {
      errors.successAddress = { code: "address.contractNotSupported" };
    }

    if (!isValidStellarAddress(failureAddress)) {
      errors.failureAddress = { code: "address.invalid" };
    } else if (!isAccountAddress(failureAddress)) {
      errors.failureAddress = { code: "address.contractNotSupported" };
    } else if (successAddress === failureAddress) {
      errors.failureAddress = { code: "failureAddress.sameAsSuccess" };
    }
  } else {
    if (!isValidStellarAddress(successAddress)) {
      errors.successAddress = { code: "address.invalid" };
    }

    if (!isValidStellarAddress(failureAddress)) {
      errors.failureAddress = { code: "address.invalid" };
    } else if (successAddress === failureAddress) {
      errors.failureAddress = { code: "failureAddress.sameAsSuccess" };
    }
  }


  if (!verifierAddress) {
    errors.verifierAddress = { code: "verifier.required" };
  } else if (!isValidStellarAddress(verifierAddress)) {
    errors.verifierAddress = { code: "address.invalid" };
  } else if (!isAccountAddress(verifierAddress)) {
    errors.verifierAddress = { code: "address.contractNotSupported" };
  } else if (
    creatorAddress?.trim() &&
    verifierAddress === creatorAddress.trim()
  ) {
    errors.verifierAddress = { code: "verifier.isCreator" };
  } else if (verifierAddress === successAddress) {
    errors.verifierAddress = { code: "verifier.sameAsSuccess" };
  } else if (verifierAddress === failureAddress) {
    errors.verifierAddress = { code: "verifier.sameAsFailure" };
  }

  // Validate milestones array only when the field is present
  if ("milestones" in values) {
    const milestoneErrors = validateMilestones(values.milestones);
    if (milestoneErrors) {
      errors.milestones = milestoneErrors;
    }
  }

  // Validate milestoneTitle only when the field is present
  if (values.milestoneTitle !== undefined) {
    const title = values.milestoneTitle.trim();
    if (!title) {
      errors.milestoneTitle = { code: "milestone.title.required" };
    } else if (title.length > MILESTONE_TITLE_MAX) {
      errors.milestoneTitle = {
        code: "milestone.title.tooLong",
        params: { max: MILESTONE_TITLE_MAX },
      };
    }
  }

  // Validate milestoneCriteria only when the field is present
  if (values.milestoneCriteria !== undefined) {
    const criteria = values.milestoneCriteria.trim();
    if (!criteria) {
      errors.milestoneCriteria = { code: "milestone.criteria.required" };
    } else if (criteria.length > MILESTONE_CRITERIA_MAX) {
      errors.milestoneCriteria = {
        code: "milestone.criteria.tooLong",
        params: { max: MILESTONE_CRITERIA_MAX },
      };
    }
  }

  return errors;
}

export function hasCreateVaultErrors(errors: CreateVaultErrors): boolean {
  return Object.keys(errors).length > 0;
}

/**
 * Returns true when amount is a valid positive number that strictly exceeds the
 * available balance. Returns false when either value is not a finite number so
 * the caller can treat an unknown balance as non-blocking.
 */
export function exceedsBalance(amount: string, balance: string | null): boolean {
  if (balance === null) return false;
  const a = Number(amount);
  const b = Number(balance);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return a > b;
}
