import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { TITLE, createReadyItem, signIn } from './helpers';

const SALE_PRICE = '25,00';

test.describe('Kernstrecke', () => {
  test('Anmeldung, Erfassen, Stub-Analyse, Verkauf und CSV', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);

    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Als verkauft markieren' }).click();
    await expect(page.getByRole('heading', { name: 'Verkauft' })).toBeVisible();
    await page.getByLabel('Verkaufspreis €').fill(SALE_PRICE);
    await expect(page.getByRole('button', { name: 'Verkauf speichern' })).toBeEnabled();
    await page.getByRole('button', { name: 'Verkauf speichern' }).click();
    // Der Betrag steht als Überschrift und in Erlös/Netto; die erste Fundstelle genügt.
    await expect(page.getByText('25,00 €').first()).toBeVisible({ timeout: 15_000 });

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

    // Auch ein von Hand eingetragener Verkauf zählt zum Erlös.
    await page.goto('/account');
    await expect(page.getByText('Erlös', { exact: true }).locator('..')).toContainText(/\d €/);
  });
});
