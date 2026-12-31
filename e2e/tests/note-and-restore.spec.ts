import { expect, test } from '@playwright/test';
import { createReadyItem, signIn } from './helpers';

test.describe('Notiz und Zurückholen', () => {
  test('Notiz wird gefunden, verworfener Artikel kommt zurück', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);
    const itemPath = new URL(page.url()).pathname;
    const row = page.locator(`a[href="${itemPath}"]`);
    const note = `Kabel in Schublade ${Date.now()}`;

    const section = page.locator('details', { has: page.locator('summary', { hasText: 'Notiz' }) });
    await section.locator('summary').click();
    await section.getByLabel('Notiz').fill(note);
    await section.getByRole('button', { name: 'Notiz speichern' }).click();
    await expect(section.locator('summary')).toContainText(note);

    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Artikel verwerfen' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Verwerfen' }).click();
    await expect(page.getByText('Storniert').first()).toBeVisible();

    await page.goto('/bestand');
    await page.getByRole('searchbox').fill(note);
    await expect(row).toHaveCount(0);
    await page.getByRole('tab', { name: /^Archiv/ }).click();
    await row.click();

    await page.getByRole('button', { name: 'Artikel zurückholen' }).click();
    await expect(page.getByText('Wie ist der Zustand?')).toBeVisible();
    await page.getByRole('button', { name: 'Zustand aktualisieren' }).click();
    await expect(page.getByText('Bereit', { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(section.locator('summary')).toContainText(note);
  });
});
