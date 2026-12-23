import type { RefObject } from "react";
import { Field } from "./Field";
import { Text } from "./Text";
import { useT } from "../i18n";
import { useValidationMessage } from "../hooks/useValidationMessage";
import {
  DEADLINE_PRESETS,
  getPresetLabel,
  type DeadlinePreset,
} from "../utils/deadlinePresets";
import { formatUsdcInput, parseUsdcInput } from "../utils/usdcInput";
import type {
  CreateVaultErrors,
  CreateVaultMilestoneInput,
  ValidationIssue,
} from "../utils/vaultValidation";
import "./CreateVaultSections.css";

export interface MilestoneFormRow extends CreateVaultMilestoneInput {
  id: string;
}

interface AmountDeadlineSectionProps {
  amount: string;
  amountError?: ValidationIssue | string;
  amountRef: RefObject<HTMLInputElement>;
  balance?: string | null;
  amountExceedsBalance: boolean;
  deadline: string;
  deadlineError?: ValidationIssue | string;
  deadlineRef: RefObject<HTMLInputElement>;
  selectedPreset: DeadlinePreset | null;
  onAmountChange: (value: string) => void;
  onDeadlineChange: (value: string) => void;
  onPresetSelect: (preset: DeadlinePreset) => void;
}

function resolveError(
  error: ValidationIssue | string | undefined,
  formatIssue: (issue?: ValidationIssue) => string | undefined,
): string | undefined {
  if (!error) return undefined;
  return typeof error === "string" ? error : formatIssue(error);
}

export function AmountDeadlineSection({
  amount,
  amountError,
  amountRef,
  balance,
  amountExceedsBalance,
  deadline,
  deadlineError,
  deadlineRef,
  selectedPreset,
  onAmountChange,
  onDeadlineChange,
  onPresetSelect,
}: AmountDeadlineSectionProps) {
  const t = useT();
  const formatIssue = useValidationMessage();

  return (
    <div className="create-vault-section">
      <Field
        ref={amountRef}
        id="create-vault-amount"
        label={t("createVault.sections.amountLabel")}
        type="text"
        value={formatUsdcInput(amount)}
        onChange={(event) => onAmountChange(parseUsdcInput(event.target.value))}
        placeholder="1000"
        error={resolveError(amountError, formatIssue)}
        required
      />
      {amountExceedsBalance && (
        <p role="status" className="create-vault-warning">
          {t("createVault.sections.amountExceedsBalance", {
            balance: balance ?? "",
          })}
        </p>
      )}
      <div className="create-vault-presets">
        {DEADLINE_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            className={`create-vault-preset${selectedPreset === preset ? " is-active" : ""}`}
            onClick={() => onPresetSelect(preset)}
            aria-pressed={selectedPreset === preset}
            style={{ fontWeight: selectedPreset === preset ? 600 : 400 }}
          >
            {getPresetLabel(preset)}
          </button>
        ))}
      </div>
      <Field
        ref={deadlineRef}
        id="create-vault-deadline"
        label={t("createVault.sections.deadlineLabel")}
        type="datetime-local"
        value={deadline}
        onChange={(event) => onDeadlineChange(event.target.value)}
        error={resolveError(deadlineError, formatIssue)}
        required
      />
    </div>
  );
}

interface DestinationsSectionProps {
  successAddress: string;
  failureAddress: string;
  successAddressRef: RefObject<HTMLInputElement>;
  failureAddressRef: RefObject<HTMLInputElement>;
  errors: CreateVaultErrors;
  onSuccessAddressChange: (value: string) => void;
  onFailureAddressChange: (value: string) => void;
}

export function DestinationsSection({
  successAddress,
  failureAddress,
  successAddressRef,
  failureAddressRef,
  errors,
  onSuccessAddressChange,
  onFailureAddressChange,
}: DestinationsSectionProps) {
  const t = useT();
  const formatIssue = useValidationMessage();

  return (
    <div className="create-vault-section">
      <Field
        ref={successAddressRef}
        id="create-vault-success-address"
        label={t("createVault.sections.successAddressLabel")}
        type="text"
        value={successAddress}
        onChange={(event) => onSuccessAddressChange(event.target.value)}
        placeholder="G..."
        error={formatIssue(errors.successAddress)}
        required
      />
      <Field
        ref={failureAddressRef}
        id="create-vault-failure-address"
        label={t("createVault.sections.failureAddressLabel")}
        type="text"
        value={failureAddress}
        onChange={(event) => onFailureAddressChange(event.target.value)}
        placeholder="G..."
        error={formatIssue(errors.failureAddress)}
        required
      />
    </div>
  );
}

interface VerifierSectionProps {
  verifierAddress: string;
  verifierAddressRef: RefObject<HTMLInputElement>;
  error?: ValidationIssue | string;
  onChange: (value: string) => void;
}

export function VerifierSection({
  verifierAddress,
  verifierAddressRef,
  error,
  onChange,
}: VerifierSectionProps) {
  const t = useT();
  const formatIssue = useValidationMessage();

  return (
    <div className="create-vault-section">
      <Field
        ref={verifierAddressRef}
        id="create-vault-verifier-address"
        label={t("createVault.sections.verifierAddressLabel")}
        type="text"
        value={verifierAddress}
        onChange={(event) => onChange(event.target.value)}
        placeholder="G..."
        error={resolveError(error, formatIssue)}
        required
      />
    </div>
  );
}

interface MilestonesSectionProps {
  milestones: MilestoneFormRow[];
  errors: CreateVaultErrors["milestones"];
  titleRefs: React.MutableRefObject<Record<string, HTMLInputElement | null>>;
  criteriaRefs: React.MutableRefObject<Record<string, HTMLInputElement | null>>;
  onUpdate: (id: string, field: keyof CreateVaultMilestoneInput, value: string) => void;
  onMove: (id: string, direction: "up" | "down") => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
}

export function MilestonesSection({
  milestones,
  errors,
  titleRefs,
  criteriaRefs,
  onUpdate,
  onMove,
  onRemove,
  onAdd,
}: MilestonesSectionProps) {
  const t = useT();
  const formatIssue = useValidationMessage();

  return (
    <section className="create-vault-milestones" aria-labelledby="create-vault-milestones-heading">
      <div>
        <Text role="body" as="h2" id="create-vault-milestones-heading">
          {t("createVault.sections.milestonesHeading")}
        </Text>
        <Text role="caption" as="p" className="create-vault-muted">
          {t("createVault.sections.milestonesDescription")}
        </Text>
      </div>
      {errors?.form && (
        <Text role="caption" as="p" id="create-vault-milestones-error" className="create-vault-error">
          {formatIssue(errors.form)}
        </Text>
      )}
      <div className="create-vault-milestone-list">
        {milestones.map((milestone, index) => {
          const rowErrors = errors?.rows?.[index];
          const canMoveUp = index > 0;
          const canMoveDown = index < milestones.length - 1;
          const milestoneNumber = index + 1;
          return (
            <fieldset key={milestone.id} className="create-vault-milestone">
              <legend>
                <Text role="caption" as="span">
                  {t("createVault.sections.milestoneLegend", { index: milestoneNumber })}
                </Text>
              </legend>
              <Field
                ref={(node) => {
                  titleRefs.current[milestone.id] = node;
                }}
                id={`create-vault-milestone-${index}-title`}
                label={t("createVault.sections.milestoneTitleLabel", { index: milestoneNumber })}
                type="text"
                value={milestone.title}
                onChange={(event) => onUpdate(milestone.id, "title", event.target.value)}
                placeholder={t("createVault.sections.milestoneTitlePlaceholder")}
                error={formatIssue(rowErrors?.title)}
                required
              />
              <Field
                ref={(node) => {
                  criteriaRefs.current[milestone.id] = node;
                }}
                id={`create-vault-milestone-${index}-criteria`}
                label={t("createVault.sections.milestoneCriteriaLabel", { index: milestoneNumber })}
                type="text"
                value={milestone.criteria}
                onChange={(event) => onUpdate(milestone.id, "criteria", event.target.value)}
                placeholder={t("createVault.sections.milestoneCriteriaPlaceholder")}
                error={formatIssue(rowErrors?.criteria)}
                required
              />
              <div className="create-vault-milestone-actions">
                <button type="button" onClick={() => onMove(milestone.id, "up")} disabled={!canMoveUp}>
                  {t("createVault.sections.moveUp")}
                </button>
                <button type="button" onClick={() => onMove(milestone.id, "down")} disabled={!canMoveDown}>
                  {t("createVault.sections.moveDown")}
                </button>
                <button
                  type="button"
                  className="create-vault-remove"
                  onClick={() => onRemove(milestone.id)}
                  aria-label={t("createVault.sections.removeMilestoneAria", { index: milestoneNumber })}
                >
                  {t("createVault.sections.remove")}
                </button>
              </div>
            </fieldset>
          );
        })}
      </div>
      <button type="button" className="create-vault-add-milestone" onClick={onAdd}>
        {t("createVault.sections.addMilestone")}
      </button>
    </section>
  );
}
