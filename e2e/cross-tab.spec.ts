import { test, expect } from './fixtures/test';

test.describe('Cross-tab synchronization', () => {
  test('switching locale in one tab updates the navigation in another tab', async ({
    context,
    page: pageOne,
  }) => {
    await pageOne.goto('/');
    const pageTwo = await context.newPage();
    await pageTwo.goto('/');

    // Both tabs start in English.
    await expect(pageOne.getByRole('navigation', { name: 'Main navigation' })).toContainText('Home');
    await expect(pageTwo.getByRole('navigation', { name: 'Main navigation' })).toContainText('Home');

    // Switch the locale in page 1.
    await pageOne.getByRole('combobox', { name: 'Language' }).selectOption('es');

    // Page 1 updates immediately, and page 2 follows via the cross-tab channel.
    await expect(pageOne.getByRole('navigation', { name: 'Navegación principal' })).toContainText('Inicio');
    await expect(pageTwo.getByRole('navigation', { name: 'Navegación principal' })).toContainText('Inicio');
    await expect(pageTwo.locator('html')).toHaveAttribute('lang', 'es');

    await pageTwo.close();
  });

  test('disconnecting the wallet in one tab disconnects the other tab', async ({
    context,
    page: pageOne,
  }) => {
    await pageOne.goto('/');
    const pageTwo = await context.newPage();
    await pageTwo.goto('/');

    // Connect the demo account in page 1.
    await pageOne.getByRole('button', { name: /try the demo account/i }).click();
    await expect(pageOne).toHaveURL(/\/dashboard/);
    await pageTwo.reload();

    // Page 2 restores the demo session and shows the connected wallet.
    await expect(pageTwo.locator('.wallet-connect-btn.connected')).toBeVisible();

    // Open the wallet menu in page 1 and disconnect.
    await pageOne.locator('.wallet-connect-btn.connected').click();
    await pageOne.getByRole('menuitem', { name: /disconnect/i }).click();

    // Page 2 should also become disconnected without waiting for a reload.
    await expect(pageTwo.getByRole('button', { name: /connect wallet/i })).toBeVisible({
      timeout: 5_000,
    });

    await pageTwo.close();
  });
});
