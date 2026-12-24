import { en } from '../src/i18n/en';
import { test, expect, connectDemoAccount } from './fixtures/test';

test.describe('Verifier batch approval journey', () => {
  test('selects two tasks, approves with notes, confirms, and verifies queue & history', async ({
    page,
  }) => {
    await connectDemoAccount(page);

    await page.goto('/verifier/queue');
    await expect(
      page.getByRole('heading', { level: 1, name: /pending validations/i }),
    ).toBeVisible();

    const pendingGroup = page.getByRole('group', { name: 'Pending' });
    await expect(pendingGroup).toBeVisible();

    const initialCountText = await pendingGroup.innerText();
    const initialCountMatch = initialCountText.match(/\d+/);
    expect(initialCountMatch).not.toBeNull();
    const initialCount = Number(initialCountMatch![0]);
    expect(initialCount).toBeGreaterThanOrEqual(2);

    // Select two pending tasks from the queue. The queue is API-backed: the
    // fake API seeds one vault (verified by the demo account) with two
    // pending milestones, so rows are addressed by milestone title.
    const taskOneName = 'Initial Alpha Milestone';
    const taskTwoName = 'Final Beta Milestone';
    const rowFor = (title: string) => page.getByRole('row').filter({ hasText: title });

    await rowFor(taskOneName).getByRole('checkbox').check();
    await rowFor(taskTwoName).getByRole('checkbox').check();

    const batchBar = page.getByRole('region', { name: 'Batch actions' });
    await expect(batchBar).toContainText(en['verifier.batch.selected'].split('|')[1].replace('{count}', '2'));

    // Open batch approval confirmation modal
    await batchBar.getByRole('button', { name: /approve selected/i }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('This action will affect 2 validations.');

    const approvalNotes = 'Batch verified deliverables and release artifacts.';
    await dialog.getByLabel(/verification notes/i).fill(approvalNotes);
    await dialog.getByRole('button', { name: /confirm approve/i }).click();
    await expect(dialog).not.toBeVisible();

    // Queue count decrements from N to N-2 and both tasks leave the queue
    const expectedCount = initialCount - 2;
    await expect(pendingGroup).toContainText(String(expectedCount));
    await expect(rowFor(taskOneName)).toHaveCount(0);
    await expect(rowFor(taskTwoName)).toHaveCount(0);

    // Navigate to history and verify both approved tasks appear
    await page.getByRole('button', { name: /view history/i }).click();
    await expect(page).toHaveURL(/\/verifier\/history/);
    await expect(
      page.getByRole('heading', { level: 1, name: /validation history/i }),
    ).toBeVisible();

    await expect(page.getByText(taskOneName)).toBeVisible();
    await expect(page.getByText(taskTwoName)).toBeVisible();
    await expect(page.getByText(approvalNotes).first()).toBeVisible();
  });
});
