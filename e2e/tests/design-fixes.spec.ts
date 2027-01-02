import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { createReadyItem, signIn } from './helpers';

const PHONE = { width: 390, height: 844 };

/** Was ein Tipp auf die Unterkante des Knopfs in der Mitte trifft. */
async function hitAtBottomCenter(page: Page, name: string): Promise<boolean> {
  return page.getByRole('button', { name }).evaluate((button) => {
    const box = button.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.bottom - 2);
    return button.contains(hit);
  });
}

test.describe('Bedienung', () => {
  test('Kamera-Knopf überdeckt die Hauptaktion am Handy nicht', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await signIn(page);
    await page.goto('/new');
    await page.locator('input[type="file"][multiple]').setInputFiles(path.join(__dirname, '..', 'fixtures', 'item.jpg'));
    await expect(page.getByRole('button', { name: 'Analysieren' })).toBeEnabled();
    expect(await hitAtBottomCenter(page, 'Analysieren')).toBe(true);
  });

  test('Bestand behält Filter und Suche nach Zurück, neue Seiten beginnen oben', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await signIn(page);
    await createReadyItem(page);

    await page.goto('/bestand');
    await page.getByLabel('Artikel suchen').pressSequentially('Testjacke');
    await page.getByRole('tab', { name: /^Inserieren/ }).click();
    await expect(page).toHaveURL(/phase=ready/);
    await page.locator('main a[href^="/items/"]').first().click();
    await expect(page.getByRole('button', { name: 'Weitere Aktionen' })).toBeVisible();

    await page.evaluate(() => window.scrollTo(0, 800));
    await page.goBack();
    await expect(page.getByRole('tab', { name: /^Inserieren/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByLabel('Artikel suchen')).toHaveValue('Testjacke');

    await page.locator('main a[href^="/items/"]').first().click();
    await expect(page.getByRole('button', { name: 'Weitere Aktionen' })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 800));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
    await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Mehr' }).click();
    await expect(page.getByRole('heading', { name: 'Mehr' })).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page).toHaveTitle('Mehr · Resale OS');
  });

  test('Serverfehler steht auf Deutsch da und lässt sich wiederholen', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);
    const itemPath = new URL(page.url()).pathname;
    const broken = { status: 500, json: { error_code: 'ERR_UNKNOWN', message: 'An unexpected error occurred.', details: {} } };

    await page.route(/127\.0\.0\.1:\d+\/api\/items/, (route) => route.fulfill(broken));
    await page.goto(itemPath);
    await expect(page.getByText('Artikel konnte nicht geladen werden')).toBeVisible();
    await expect(page.getByText('Der Server hat gerade ein Problem.')).toBeVisible();
    await expect(page.getByText('unexpected error')).toHaveCount(0);

    await page.unroute(/127\.0\.0\.1:\d+\/api\/items/);
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await expect(page.getByRole('button', { name: 'Weitere Aktionen' })).toBeVisible();

    await page.goto('/items/00000000-0000-4000-8000-000000000009');
    await expect(page.getByText('Artikel nicht gefunden')).toBeVisible();
  });

  test('Dialog hält den Fokus und gibt ihn an den Auslöser zurück', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);
    const more = page.getByRole('button', { name: 'Weitere Aktionen' });
    await more.click();
    await page.getByRole('menuitem', { name: 'Als verkauft markieren' }).click();
    const dialog = page.getByRole('dialog', { name: 'Verkauft' });
    await expect(dialog).toBeVisible();
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let i = 0; i < 25; i += 1) {
        await page.keyboard.press(key);
        expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      }
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(more).toBeFocused();
  });

  test('Seitenleiste führt zu Etiketten und Mitteilungen', async ({ page }) => {
    await signIn(page);
    const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
    await nav.getByRole('link', { name: 'Etiketten' }).click();
    await expect(page.getByRole('heading', { name: 'Etiketten', level: 1 })).toBeVisible();
    await nav.getByRole('link', { name: 'Mitteilungen' }).click();
    await expect(page.getByRole('heading', { name: 'Mitteilungen', level: 1 })).toBeVisible();
  });
});
