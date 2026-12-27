import { expect, test } from '@playwright/test';
import { createReadyItem, signIn } from './helpers';

test.describe('Versand nach dem Verkauf', () => {
  test('Verkaufter Artikel steht auf Heute, wird verschickt und lässt sich zurücksetzen', async ({ page }) => {
    const location = `Regal ${Date.now()}`;
    await signIn(page);
    await createReadyItem(page);
    await page.locator('summary', { hasText: 'Lagerort' }).click();
    await page.getByLabel('Lagerort', { exact: true }).fill(location);
    await page.getByRole('button', { name: 'Lagerort speichern' }).click();
    await expect(page.locator('summary', { hasText: location })).toBeVisible();

    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Als verkauft markieren' }).click();
    await page.getByLabel('Verkaufspreis €').fill('25,00');
    await page.getByRole('button', { name: 'Verkauf speichern' }).click();
    await expect(page.getByText('Noch nicht verschickt')).toBeVisible({ timeout: 15_000 });
    const itemUrl = page.url();

    // Auf Heute steht er mit Lagerort, ein Tipp erledigt ihn.
    await page.goto('/');
    const list = page.getByRole('region', { name: 'Zu verschicken' });
    await expect(list.getByText(location)).toBeVisible();
    const row = list.locator('div', { hasText: location, has: page.getByRole('button', { name: 'Verschickt' }) }).last();
    await row.getByRole('button', { name: 'Verschickt' }).click();
    await expect(page.getByText('Als verschickt markiert.')).toBeVisible();
    await expect(page.getByText(location)).toHaveCount(0);

    // Sendungsnummer nachtragen, sie bleibt nach dem Neuladen.
    await page.goto(itemUrl);
    await expect(page.getByText(/^Verschickt am /)).toBeVisible();
    await page.getByLabel('Sendungsnummer (optional)').fill('00340434161094000000');
    await page.getByRole('button', { name: 'Nummer speichern' }).click();
    await expect(page.getByRole('button', { name: 'Nummer speichern' })).toBeDisabled();
    await page.reload();
    await expect(page.getByLabel('Sendungsnummer (optional)')).toHaveValue('00340434161094000000');

    // Zurücksetzen bringt ihn wieder auf die Liste, Abholung geht auch.
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(page.getByText('Noch nicht verschickt')).toBeVisible();
    await page.getByRole('button', { name: 'Übergeben', exact: true }).click();
    await expect(page.getByText(/^Übergeben am /)).toBeVisible();
  });
});
