import { expect, test, type Page } from '@playwright/test';
import { createReadyItem, signIn } from './helpers';

const card = (page: Page, portal: string) =>
  page
    .getByRole('link', { name: 'Portal öffnen' })
    .locator('xpath=../..')
    .filter({ has: page.getByText(portal, { exact: true }) });

const title = (page: Page, portal: string) => card(page, portal).locator('input[type="text"]').first();
const text = (page: Page, portal: string) => card(page, portal).locator('textarea');
const price = (page: Page, portal: string) => card(page, portal).locator('input[type="number"]');

test.describe('Kanal-Karten', () => {
  test('Eigene Texte und Preise überstehen Neuladen, Neu erzeugen und Zielwechsel', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);

    // Speichern: „Als kopiert markieren“ legt alle drei Karten an.
    await title(page, 'Kleinanzeigen').fill('Eigener Titel');
    await text(page, 'Kleinanzeigen').fill('Mein eigener Text.');
    await price(page, 'Kleinanzeigen').fill('27.50');
    await price(page, 'eBay').fill('31.00');
    await page.getByLabel('Startpreis in Euro').fill('30');
    await card(page, 'Kleinanzeigen').getByRole('button', { name: 'Als kopiert markieren' }).click();
    await expect(card(page, 'Kleinanzeigen').getByRole('button', { name: 'Online bestätigen' })).toBeVisible();

    // Neuladen: gespeicherte Karten kommen zurück, nichts wird neu erzeugt.
    const generated: string[] = [];
    page.on('request', (request) => {
      if (/\/generate-(title|description)/.test(request.url())) generated.push(request.url());
    });
    await page.reload();
    await expect(title(page, 'Kleinanzeigen')).toHaveValue('Eigener Titel');
    await expect(text(page, 'Kleinanzeigen')).toHaveValue('Mein eigener Text.');
    await expect(price(page, 'Kleinanzeigen')).toHaveValue('27.50');
    await expect(price(page, 'eBay')).toHaveValue('31.00');
    await expect(price(page, 'Vinted')).toHaveValue('30.00');
    expect(generated).toEqual([]);

    const expectPricesKept = async () => {
      await expect(title(page, 'eBay')).not.toHaveValue('Wird ersetzt');
      await expect(price(page, 'Kleinanzeigen')).toHaveValue('27.50');
      await expect(price(page, 'eBay')).toHaveValue('31.00');
      await expect(price(page, 'Vinted')).toHaveValue('30.00');
    };

    // Neu erzeugen ersetzt den Text im Entwurf, nicht den Preis.
    await title(page, 'eBay').fill('Wird ersetzt');
    await page.getByRole('button', { name: 'Neu erzeugen' }).click();
    await expectPricesKept();

    // Dasselbe beim Wechsel des Verkaufsziels.
    await title(page, 'eBay').fill('Wird ersetzt');
    await page.getByLabel('Verkaufsziel').selectOption('FAST_SALE');
    await expectPricesKept();

    // Auch der nächste Speichervorgang behält die Preise.
    await page.getByRole('button', { name: 'Änderungen speichern' }).click();
    await expect(page.getByText('Texte gespeichert')).toBeVisible();
    await page.reload();
    await expectPricesKept();
  });
});
