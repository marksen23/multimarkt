import { expect, test } from '@playwright/test';
import { createReadyItem, signIn, TITLE } from './helpers';

test.describe('Etiketten', () => {
  test('Kiste und Artikel drucken, der Code der Kiste öffnet ihren Inhalt', async ({ page }) => {
    await page.addInitScript(() => {
      window.print = () => document.body.setAttribute('data-printed', 'ja');
    });
    await signIn(page);
    await createReadyItem(page);
    const itemPath = new URL(page.url()).pathname;
    const box = `Kiste ${Date.now()}`;
    const place = page.locator('details', { has: page.locator('summary', { hasText: 'Lagerort' }) });
    await place.locator('summary').click();
    await place.getByRole('textbox').fill(box);
    await place.getByRole('button', { name: /speichern/i }).click();
    await expect(place.locator('summary')).toContainText(box);

    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Etikett drucken' }).click();
    await expect(page.getByText('1 Artikel ausgewählt')).toBeVisible();
    await page.getByLabel(box, { exact: true }).check();
    await page.getByLabel('Neuer Lagerort').fill(`${box}0`);
    await page.getByRole('button', { name: 'Dazu' }).click();

    const used = page.getByLabel('Schon verbrauchte Etiketten auf dem ersten Blatt');
    await used.fill('24');
    await expect(page.getByRole('button', { name: 'Etiketten drucken' })).toBeDisabled();
    await used.fill('22');
    await page.getByRole('button', { name: '3 Etiketten auf 2 Blättern drucken' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-printed', 'ja');

    // Beim Drucken bleiben nur die Bögen übrig.
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByRole('heading', { name: 'Etiketten' })).toBeHidden();
    await expect(page.locator('.label-sheet')).toHaveCount(2);
    await expect(page.locator('.label-sheet').getByText(TITLE)).toBeVisible();
    await page.emulateMedia({ media: 'screen' });

    await page.goto(`/bestand?ort=${encodeURIComponent(box)}`);
    await expect(page.locator(`a[href="${itemPath}"]`)).toBeVisible();
    await expect(page.getByText('1 angezeigt')).toBeVisible();

    // Die neue Kiste ist leer. Der ähnliche Name zählt nicht als Treffer.
    await page.goto(`/bestand?ort=${encodeURIComponent(`${box}0`)}`);
    await expect(page.getByText('Hier liegt gerade nichts')).toBeVisible();
    await page.getByRole('button', { name: 'Alle anzeigen' }).click();
    await expect(page.locator(`a[href="${itemPath}"]`)).toBeVisible();
  });
});
