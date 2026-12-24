import { translate } from '../../i18n/translate';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BatchActionBar } from '../BatchActionBar';

describe('BatchActionBar', () => {
  const onApprove = vi.fn();
  const onReject = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  function renderBar(
    props: Partial<React.ComponentProps<typeof BatchActionBar>> = {},
  ) {
    return render(
      <BatchActionBar
        selectedCount={2}
        onApprove={onApprove}
        onReject={onReject}
        {...props}
      />,
    );
  }

  it('disables both buttons when nothing is selected', () => {
    renderBar({ selectedCount: 0 });

    expect(screen.getByText(translate('en', 'verifier.batch.selected', { count: 0 }))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Approve Selected/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Reject Selected/i })).toBeDisabled();
  });

  it('styles the batch buttons with contrast-safe foreground tokens', () => {
    renderBar();

    const approveStyle = screen.getByRole('button', { name: /Approve Selected/i }).getAttribute('style');
    expect(approveStyle).toContain('var(--success)');
    expect(approveStyle).toContain('var(--success-fg)');

    const rejectStyle = screen.getByRole('button', { name: /Reject Selected/i }).getAttribute('style');
    expect(rejectStyle).toContain('var(--danger-transparent)');
    expect(rejectStyle).toContain('var(--danger)');
  });

  it('opens the confirmation modal when Approve Selected is clicked', () => {
    renderBar();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Approve Selected/i }));

    expect(screen.getByRole('dialog', { name: 'Confirm Validation' })).toBeInTheDocument();
    expect(screen.getByTestId('batch-affected-count')).toHaveTextContent('2 validations');
  });

  it('blocks confirmation when notes exceed 2000 characters', async () => {
    renderBar();

    fireEvent.click(screen.getByRole('button', { name: /Approve Selected/i }));
    fireEvent.change(screen.getByLabelText(/Verification Notes/i), {
      target: { value: 'a'.repeat(2001) },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Approve/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Notes must be 2000 characters or fewer.',
    );
    expect(onApprove).not.toHaveBeenCalled();
  });

  it('passes the entered notes to onApprove', async () => {
    renderBar();

    fireEvent.click(screen.getByRole('button', { name: /Approve Selected/i }));
    fireEvent.change(screen.getByLabelText(/Verification Notes/i), {
      target: { value: 'All milestones verified.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Approve/i }));

    await waitFor(() => {
      expect(onApprove).toHaveBeenCalledWith('All milestones verified.');
    });
    expect(onReject).not.toHaveBeenCalled();
  });

  // ── Progress display ────────────────────────────────────────────────────────

  it('shows chunk progress on the approve button when progress prop is set', () => {
    renderBar({ progress: { done: 1, total: 3 }, isSubmitting: true });

    const approveBtn = screen.getByRole('button', { name: /Approve Selected/i });
    expect(approveBtn).toHaveTextContent('Submitting 1/3');
  });

  it('does not show progress when total is 1 (single-chunk run)', () => {
    renderBar({ progress: { done: 0, total: 1 }, isSubmitting: true });

    const approveBtn = screen.getByRole('button', { name: /Approve Selected/i });
    expect(approveBtn).toHaveTextContent('Processing…');
    expect(approveBtn).not.toHaveTextContent('Submitting');
  });

  it('disables both action buttons while isSubmitting', () => {
    renderBar({ isSubmitting: true });

    expect(screen.getByRole('button', { name: /Approve Selected/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Reject Selected/i })).toBeDisabled();
  });

  // ── Summary display ─────────────────────────────────────────────────────────

  it('renders the summary string when provided', () => {
    renderBar({ summary: '18 approved, 2 failed' });

    expect(screen.getByTestId('batch-summary')).toHaveTextContent('18 approved, 2 failed');
  });

  it('does not render summary element when summary is null', () => {
    renderBar({ summary: null });

    expect(screen.queryByTestId('batch-summary')).not.toBeInTheDocument();
  });
});
