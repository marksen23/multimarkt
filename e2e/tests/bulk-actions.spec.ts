import { expect, test, type Page } from '@playwright/test';
import { createReadyItem, signIn } from './helpers';

/** Umweg über die API für das, was andere Tests schon an der Oberfläche prüfen. */
async function patchItem(page: Page, itemId: string, path: string, data: object): Promise<void> {
  const token = await page.evaluate(() => localStorage.getItem('resale_os_access_token'));
  const response = await page.request.patch(`/api/items/${itemId}/${path}`, {
    data,
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(response.ok()).toBe(true);
}

async function createNamedItem(page: Page, title: string): Promise<string> {
  await createReadyItem(page);
  const itemId = /items\/([0-9a-f-]+)/.exec(page.url())![1];
  await patchItem(page, itemId, 'title', { title });
  return itemId;
}

test.describe('Mehrere Artikel auf einmal ändern', () => {
  test('Lagerort setzen und Preis bis zum Mindestpreis senken', async ({ page }) => {
    test.setTimeout(90_000);
    const run = String(Date.now());
    const online = `Online ${run}`;
    const ready = `Bereit ${run}`;
    await signIn(page);

    const onlineId = await createNamedItem(page, online);
    await page.getByLabel('Startpreis in Euro').fill('40');
    const card = page
      .getByRole('link', { name: 'Portal öffnen' })
      .locator('xpath=../..')
      .filter({ has: page.getByText('Kleinanzeigen', { exact: true }) });
    await card.locator('input[type="number"]').fill('40');
    await card.getByRole('button', { name: 'Als kopiert markieren' }).click();
    await card.getByRole('button', { name: 'Online bestätigen' }).click();
    await expect(page.getByRole('region', { name: 'Preissenkung' })).toBeVisible({ timeout: 15_000 });
    await patchItem(page, onlineId, 'markdown', { status: 'INHERIT', floorPrice: 35 });
    await createNamedItem(page, ready);

    await page.goto('/bestand');
    await page.getByLabel('Artikel suchen').fill(run);
    await page.getByRole('button', { name: 'Auswählen', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Preis senken' })).toBeDisabled();
    await page.getByRole('checkbox', { name: ready }).click();
    await expect(page.getByText('1 von 2 ausgewählt')).toBeVisible();
    await page.getByRole('button', { name: 'Alle auswählen' }).click();
    await expect(page.getByText('2 von 2 ausgewählt')).toBeVisible();

    // Lagerort für beide.
    await page.getByRole('button', { name: 'Lagerort', exact: true }).click();
    const location = page.getByRole('dialog', { name: 'Lagerort setzen' });
    await location.getByLabel('Lagerort').fill(`Regal ${run}`);
    await location.getByRole('button', { name: 'Für 2 Artikel setzen' }).click();
    await expect(location).toHaveCount(0);
    await expect(page.getByRole('checkbox').getByText(`Regal ${run}`)).toHaveCount(2);

    // 20 % wären 32 €, der Mindestpreis hält bei 35 €. Der andere Artikel ist nicht online.
    await page.getByRole('button', { name: 'Preis senken' }).click();
    const drop = page.getByRole('dialog', { name: 'Preis senken' });
    await drop.getByLabel('Senkung in Prozent').fill('20');
    await drop.getByRole('button', { name: 'Vorschau' }).click();
    await expect(drop.getByRole('listitem').filter({ hasText: online })).toContainText('35,00 €');
    await expect(drop.getByRole('listitem').filter({ hasText: ready })).toContainText('Nicht online.');
    await drop.getByRole('button', { name: '1 Artikel um 20 % senken' }).click();
    await expect(drop.getByText('1 als Aufgabe auf Heute')).toBeVisible();
    await drop.getByRole('button', { name: 'Fertig' }).click();

    // Ein zweiter Durchgang legt keine zweite Aufgabe an.
    await page.getByRole('button', { name: 'Preis senken' }).click();
    await drop.getByRole('button', { name: 'Vorschau' }).click();
    await expect(drop.getByRole('listitem').filter({ hasText: online })).toContainText('wartet schon');
    await expect(drop.getByRole('button', { name: 'Nichts zu senken' })).toBeDisabled();
    await page.keyboard.press('Escape');

    await page.goto(`/items/${onlineId}`);
    await expect(page.getByText('Preis auf 35,00 € senken')).toHaveCount(1);

    // Ohne Auswahlmodus öffnet ein Tipp wieder den Artikel.
    await page.goto('/bestand');
    await page.getByLabel('Artikel suchen').fill(run);
    await page.getByRole('link', { name: new RegExp(ready) }).click();
    await expect(page).toHaveURL(/\/items\//);
  });
});
