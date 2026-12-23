import { test, expect } from './fixtures/test';
import { en } from '../src/i18n/en';
import { es } from '../src/i18n/es';
import { LOCALE_STORAGE_KEY } from '../src/i18n/LocaleContext';
import { LOCALE_LABELS } from '../src/i18n/types';

test.describe('Language switching and persistence', () => {
  test.afterEach(async ({ page }) => {
    await page.evaluate((key) => {
      try {
        localStorage.removeItem(key);
      } catch {
        // Ignore storage errors if page is on a non-origin URL.
      }
    }, LOCALE_STORAGE_KEY);
  });

  test('switches to Spanish and persists across navigation', async ({ page }) => {
    await page.goto('/');

    const html = page.locator('html');
    await expect(html).toHaveAttribute('lang', 'en');
    await expect(
      page.getByRole('heading', { name: en['home.hero.title'] }),
    ).toBeVisible();

    const selector = page.getByRole('combobox', {
      name: en['i18n.selectLanguage'],
    });
    await expect(selector).toBeVisible();
    await selector.selectOption({ label: LOCALE_LABELS.es });

    await expect(html).toHaveAttribute('lang', 'es');
    const stored = await page.evaluate(
      (key) => localStorage.getItem(key),
      LOCALE_STORAGE_KEY,
    );
    expect(stored).toBe('es');

    const nav = page.getByRole('navigation', { name: es['nav.mainAria'] });
    await expect(
      nav.getByRole('link', { name: es['nav.home'] }),
    ).toBeVisible();
    await expect(
      nav.getByRole('link', { name: es['nav.dashboard'] }),
    ).toBeVisible();
    await expect(
      nav.getByRole('link', { name: es['nav.vaults'] }),
    ).toBeVisible();

    await expect(
      page.getByRole('heading', { name: es['home.hero.title'] }),
    ).toBeVisible();

    await nav.getByRole('link', { name: es['nav.vaults'] }).click();
    await expect(page).toHaveURL(/\/vaults/);
    await expect(html).toHaveAttribute('lang', 'es');
    await expect(
      page.getByRole('heading', { name: es['vaults.title'] }),
    ).toBeVisible();

    await nav.getByRole('link', { name: es['nav.dashboard'] }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(html).toHaveAttribute('lang', 'es');
    await expect(
      page.getByRole('heading', { name: es['dashboard.title'] }),
    ).toBeVisible();

    await page.reload();
    await expect(html).toHaveAttribute('lang', 'es');
    await expect(
      page.getByRole('heading', { name: es['dashboard.title'] }),
    ).toBeVisible();
    await expect(
      page
        .getByRole('navigation', { name: es['nav.mainAria'] })
        .getByRole('link', { name: es['nav.vaults'] }),
    ).toBeVisible();
  });

  test('restores English', async ({ page }) => {
    await page.goto('/');

    const html = page.locator('html');
    const enSelector = page.getByRole('combobox', {
      name: en['i18n.selectLanguage'],
    });
    await enSelector.selectOption({ label: LOCALE_LABELS.es });

    await expect(html).toHaveAttribute('lang', 'es');
    await expect(
      page.getByRole('heading', { name: es['home.hero.title'] }),
    ).toBeVisible();

    const esSelector = page.getByRole('combobox', {
      name: es['i18n.selectLanguage'],
    });
    await esSelector.selectOption({ label: LOCALE_LABELS.en });

    await expect(html).toHaveAttribute('lang', 'en');
    const stored = await page.evaluate(
      (key) => localStorage.getItem(key),
      LOCALE_STORAGE_KEY,
    );
    expect(stored).toBe('en');

    await expect(
      page.getByRole('heading', { name: en['home.hero.title'] }),
    ).toBeVisible();

    const nav = page.getByRole('navigation', { name: en['nav.mainAria'] });
    await expect(
      nav.getByRole('link', { name: en['nav.dashboard'] }),
    ).toBeVisible();
    await expect(
      nav.getByRole('link', { name: en['nav.vaults'] }),
    ).toBeVisible();

    await page.reload();
    await expect(html).toHaveAttribute('lang', 'en');
    await expect(
      page.getByRole('heading', { name: en['home.hero.title'] }),
    ).toBeVisible();
  });
});
