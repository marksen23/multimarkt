import { expect, test } from '@playwright/test';
import path from 'node:path';
import { createReadyItem, signIn } from './helpers';

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'item.jpg');

test.describe('Ähnlichen Artikel anlegen', () => {
  test('Neues Stück übernimmt Titel und Lagerort, Fotos und Zustand kommen neu', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);
    const originalPath = new URL(page.url()).pathname;
    const location = `Regal ${Date.now()}`;
    const place = page.locator('details', { has: page.locator('summary', { hasText: 'Lagerort' }) });
    await place.locator('summary').click();
    await place.getByRole('textbox').fill(location);
    await place.getByRole('button', { name: /speichern/i }).click();
    await expect(place.locator('summary')).toContainText(location);

    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Ähnlichen Artikel anlegen' }).click();
    await expect(page.getByText('Neuer Artikel angelegt.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Fotos hinzufügen' })).toBeVisible();
    expect(new URL(page.url()).pathname).not.toBe(originalPath);
    await expect(place.locator('summary')).toContainText(location);

    await page.locator('input[type="file"][multiple]').setInputFiles(FIXTURE);
    await page.getByRole('button', { name: 'Analysieren' }).click();
    await expect(page.getByText('Wie ist der Zustand?')).toBeVisible({ timeout: 30_000 });

    // Das Vorbild bleibt, wie es war.
    await page.goto(originalPath);
    await expect(page.getByText('Bereit', { exact: true })).toBeVisible();
  });
});
