import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const TOKEN = process.env.APP_ACCESS_TOKEN ?? 'e2e-not-a-secret';
const TITLE = 'E2E Testjacke blau';
const SALE_PRICE = '25,00';
const FIXTURE = path.join(__dirname, '..', 'fixtures', 'item.jpg');

test.describe('Kernstrecke', () => {
  test('Anmeldung, Erfassen, Stub-Analyse, Verkauf und CSV', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Resale OS' })).toBeVisible();
    await page.getByLabel('Access Token').fill(TOKEN);
    await page.getByRole('button', { name: 'Bestätigen' }).click();
    await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();

    await page.goto('/new');
    await expect(page.getByRole('heading', { name: 'Neuer Artikel' })).toBeVisible();

    const gallery = page.locator('input[type="file"][multiple]');
    await gallery.setInputFiles(FIXTURE);
    await expect(page.getByText('Titelbild')).toBeVisible();
    await page.getByRole('button', { name: 'Analysieren' }).click();

    await expect(page.getByText('Wie ist der Zustand?')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByLabel('Titel')).toHaveValue(TITLE);
    await expect(page.getByText('KI-Vorschlag:')).toBeVisible();

    const confirmButtons = page.getByRole('button', { name: 'Stimmt' });
    for (let i = 0; i < 12; i += 1) {
      if ((await confirmButtons.count()) === 0) break;
      await confirmButtons.first().click();
      await page.waitForTimeout(200);
    }
    await expect(confirmButtons).toHaveCount(0);

    await page.getByRole('tab', { name: 'Gut' }).click();
    await page.getByRole('button', { name: /Zustand bestätigen|Bereit stellen/ }).click();
    await expect(page.getByText('Bereit', { exact: true })).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Als verkauft markieren' }).click();
    await expect(page.getByRole('heading', { name: 'Verkauft' })).toBeVisible();
    await page.getByLabel('Verkaufspreis €').fill(SALE_PRICE);
    await expect(page.getByRole('button', { name: 'Verkauf speichern' })).toBeEnabled();
    await page.getByRole('button', { name: 'Verkauf speichern' }).click();
    await expect(page.getByText('25,00 €')).toBeVisible({ timeout: 15_000 });

    await page.goto('/verkaeufe');
    await expect(page.getByRole('heading', { name: 'Verkäufe & Gewinn' })).toBeVisible();
    await page.getByRole('tab', { name: 'Alle' }).click();
    await expect(page.getByRole('link', { name: TITLE }).first()).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'CSV' }).click();
    const download = await downloadPromise;
    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    const csv = readFileSync(filePath!, 'utf8');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain(TITLE);
    expect(csv).toContain('25,00');
    expect(csv).toMatch(/Verkaufspreis EUR/);
  });
});
