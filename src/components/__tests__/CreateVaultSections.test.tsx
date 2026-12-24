import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AmountDeadlineSection,
  DestinationsSection,
  MilestonesSection,
  VerifierSection,
} from '../CreateVaultSections';
import { useCreateVaultForm } from '../../hooks/useCreateVaultForm';
import { translate } from '../../i18n';
import * as validation from '../../utils/vaultValidation';
import { getPresetLabel } from '../../utils/deadlinePresets';

// Keep the form hook, fields, translations and refs real. Targeted validation
// spies below inject specific errors to isolate field wiring; the empty-list
// case exercises real validation. No wallet connection is needed for editing.
vi.mock('../../context/WalletContext', () => ({
  useWallet: () => ({ address: null }),
}));

const t = (key: Parameters<typeof translate>[1], params?: Parameters<typeof translate>[2]) =>
  translate('en', key, params);

function Harness({ literalErrors = false }: { literalErrors?: boolean }) {
  const form = useCreateVaultForm();
  return (
    <form aria-label="section harness" noValidate onSubmit={form.submit}>
      <AmountDeadlineSection
        amount={form.amount}
        amountError={literalErrors ? 'Amount error' : form.errors.amount}
        amountRef={form.amountRef}
        balance="10"
        amountExceedsBalance={Number(form.amount) > 10}
        deadline={form.deadline}
        deadlineError={form.errors.deadline}
        deadlineRef={form.deadlineRef}
        selectedPreset={form.selectedPreset}
        onAmountChange={form.setAmount}
        onDeadlineChange={form.setDeadline}
        onPresetSelect={form.setSelectedPreset}
      />
      <DestinationsSection
        successAddress={form.successAddress}
        failureAddress={form.failureAddress}
        successAddressRef={form.successAddressRef}
        failureAddressRef={form.failureAddressRef}
        errors={form.errors}
        onSuccessAddressChange={form.setSuccessAddress}
        onFailureAddressChange={form.setFailureAddress}
      />
      <VerifierSection
        verifierAddress={form.verifierAddress}
        verifierAddressRef={form.verifierAddressRef}
        error={literalErrors ? 'Verifier error' : form.errors.verifierAddress}
        onChange={form.setVerifierAddress}
      />
      <MilestonesSection
        milestones={form.milestones}
        errors={form.errors.milestones}
        titleRefs={form.milestoneTitleRefs}
        criteriaRefs={form.milestoneCriteriaRefs}
        onUpdate={form.updateMilestone}
        onMove={form.moveMilestone}
        onRemove={form.removeMilestone}
        onAdd={form.addMilestone}
      />
      <button type="submit">Validate</button>
    </form>
  );
}

function setup(props: Parameters<typeof Harness>[0] = {}) {
  render(<MemoryRouter><Harness {...props} /></MemoryRouter>);
  return userEvent.setup();
}

const rows = () => screen.queryAllByRole('group');
const title = (index: number) => within(rows()[index - 1]).getByLabelText(
  t('createVault.sections.milestoneTitleLabel', { index }),
);
const criteria = (index: number) => within(rows()[index - 1]).getByLabelText(
  t('createVault.sections.milestoneCriteriaLabel', { index }),
);
const action = (index: number, key: 'moveUp' | 'moveDown' | 'remove') =>
  within(rows()[index - 1]).getByRole('button', {
    name: key === 'remove'
      ? t('createVault.sections.removeMilestoneAria', { index })
      : t(`createVault.sections.${key}`),
  });
const add = () => screen.getByRole('button', { name: t('createVault.sections.addMilestone') });
const validate = () => fireEvent.submit(screen.getByRole('form', { name: 'section harness' }));

function expectError(input: HTMLElement, message: string) {
  expect(input).toHaveAttribute('aria-invalid', 'true');
  const id = input.getAttribute('aria-describedby');
  expect(id).toBeTruthy();
  expect(document.getElementById(id!)).toHaveTextContent(message);
  expect(input).toHaveAccessibleDescription(message);
}

afterEach(() => vi.restoreAllMocks());

describe('CreateVaultSections with the real form hook', () => {
  it('adds a milestone row and keeps edits attached to the correct row', async () => {
    const user = setup();
    const initialTitle = (title(1) as HTMLInputElement).value;
    await user.click(add());
    expect(rows()).toHaveLength(2);
    await user.type(title(2), 'Delivery');
    await user.type(criteria(2), 'Accepted by reviewer');
    expect(title(1)).toHaveValue(initialTitle);
    expect(title(2)).toHaveValue('Delivery');
    expect(criteria(2)).toHaveValue('Accepted by reviewer');
    await user.click(action(1, 'remove'));
    expect(rows()).toHaveLength(1);
    expect(title(1)).toHaveValue('Delivery');
    expect(criteria(1)).toHaveValue('Accepted by reviewer');
  });

  it('shows the required-milestone message when the only row is removed and validated', async () => {
    const user = setup();
    await user.click(action(1, 'remove'));
    expect(rows()).toHaveLength(0);
    validate();
    expect(screen.getByText(t('createVault.validation.milestones.required'))).toBeInTheDocument();
    await user.click(add());
    expect(rows()).toHaveLength(1);
    expect(screen.queryByText(t('createVault.validation.milestones.required'))).not.toBeInTheDocument();
  });

  it('disables boundary moves and preserves both fields through up and down reordering', async () => {
    const user = setup();
    expect(action(1, 'moveUp')).toBeDisabled();
    expect(action(1, 'moveDown')).toBeDisabled();
    await user.click(add());
    await user.type(title(2), 'Second');
    await user.type(criteria(2), 'Second criteria');
    expect(action(1, 'moveUp')).toBeDisabled();
    expect(action(2, 'moveDown')).toBeDisabled();
    expect(action(1, 'moveDown')).toBeEnabled();
    expect(action(2, 'moveUp')).toBeEnabled();
    await user.click(action(2, 'moveUp'));
    expect(title(1)).toHaveValue('Second');
    expect(criteria(1)).toHaveValue('Second criteria');
    await user.click(action(1, 'moveDown'));
    expect(title(2)).toHaveValue('Second');
    expect(criteria(2)).toHaveValue('Second criteria');
  });

  it.each(['{Enter}', ' '])('activates move controls with %s', async (key) => {
    const user = setup();
    await user.click(add());
    await user.type(title(2), 'Keyboard row');
    action(2, 'moveUp').focus();
    await user.keyboard(key);
    expect(title(1)).toHaveValue('Keyboard row');
    action(1, 'moveDown').focus();
    await user.keyboard(key);
    expect(title(2)).toHaveValue('Keyboard row');
  });

  it('associates every visible label with its input, including after reordering', async () => {
    const user = setup();
    await user.click(add());
    await user.click(action(2, 'moveUp'));
    const inputs = screen.getByRole('form').querySelectorAll('input');
    expect(inputs).toHaveLength(9);
    for (const input of inputs) {
      expect(input.labels).toHaveLength(1);
      expect(input.labels![0].htmlFor).toBe(input.id);
      expect(screen.getByLabelText(input.getAttribute('aria-label')!)).toBe(input);
    }
    expect(new Set([...inputs].map((input) => input.id)).size).toBe(inputs.length);
  });

  it.each(['title', 'criteria'] as const)('wires %s errors only to the invalid row and clears them on edit', async (field) => {
    const user = setup();
    await user.click(add());
    const code = field === 'title' ? 'milestone.title.required' : 'milestone.criteria.required';
    vi.spyOn(validation, 'validateCreateVault').mockReturnValue({
      milestones: { rows: [{}, { [field]: { code } }] },
    });
    validate();
    const invalidInput = field === 'title' ? title(2) : criteria(2);
    expectError(invalidInput, t(`createVault.validation.${code}`));
    expect(title(1)).not.toHaveAttribute('aria-invalid');
    expect(criteria(1)).not.toHaveAttribute('aria-describedby');
    expect(field === 'title' ? criteria(2) : title(2)).not.toHaveAttribute('aria-invalid');
    await user.type(invalidInput, 'Corrected');
    expect(invalidInput).not.toHaveAttribute('aria-invalid');
    expect(invalidInput).not.toHaveAttribute('aria-describedby');
  });

  it.each(['title', 'criteria'] as const)('registers the first row %s ref for validation focus', (field) => {
    setup();
    const code = field === 'title' ? 'milestone.title.required' : 'milestone.criteria.required';
    vi.spyOn(validation, 'validateCreateVault').mockReturnValue({
      milestones: { rows: [{ [field]: { code } }] },
    });
    validate();
    expect(field === 'title' ? title(1) : criteria(1)).toHaveFocus();
  });

  it('wires the remaining sections to form state, labels, presets and validation messages', async () => {
    const user = setup();
    const amount = screen.getByLabelText(t('createVault.sections.amountLabel'));
    const deadline = screen.getByLabelText(t('createVault.sections.deadlineLabel'));
    const success = screen.getByLabelText(t('createVault.sections.successAddressLabel'));
    const failure = screen.getByLabelText(t('createVault.sections.failureAddressLabel'));
    const verifier = screen.getByLabelText(t('createVault.sections.verifierAddressLabel'));
    await user.type(amount, '20');
    expect(amount).toHaveValue('20');
    expect(screen.getByRole('status')).toHaveTextContent(t('createVault.sections.amountExceedsBalance', { balance: '10' }));
    fireEvent.change(deadline, { target: { value: '2030-01-01T12:00' } });
    expect(deadline).toHaveValue('2030-01-01T12:00');
    for (const [input, value] of [[success, 'success'], [failure, 'failure'], [verifier, 'verifier']] as const) {
      await user.type(input, value);
      expect(input).toHaveValue(value);
    }
    await user.click(screen.getByRole('button', { name: getPresetLabel('7d') }));
    expect(screen.getByRole('button', { name: getPresetLabel('7d') })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: getPresetLabel('30d') })).toHaveAttribute('aria-pressed', 'false');
    vi.spyOn(validation, 'validateCreateVault').mockReturnValue({
      amount: { code: 'amount.invalid' }, deadline: { code: 'deadline.inPast' },
      successAddress: { code: 'address.invalid' }, failureAddress: { code: 'failureAddress.sameAsSuccess' },
      verifierAddress: { code: 'verifier.required' },
    });
    validate();
    expectError(amount, t('createVault.validation.amount.invalid'));
    expectError(deadline, t('createVault.validation.deadline.inPast'));
    expectError(success, t('createVault.validation.address.invalid'));
    expectError(failure, t('createVault.validation.failureAddress.sameAsSuccess'));
    expectError(verifier, t('createVault.validation.verifier.required'));
  });

  it('supports literal error props without confusing them with validation codes', () => {
    setup({ literalErrors: true });
    expectError(screen.getByLabelText(t('createVault.sections.amountLabel')), 'Amount error');
    expectError(screen.getByLabelText(t('createVault.sections.verifierAddressLabel')), 'Verifier error');
  });
});
