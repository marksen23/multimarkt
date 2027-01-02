import { expect, test, type Page } from '@playwright/test';
import { createReadyItem, openPortal, signIn } from './helpers';

const title = async (page: Page, portal: string) => (await openPortal(page, portal)).locator('input[type="text"]').first();
const text = async (page: Page, portal: string) => (await openPortal(page, portal)).locator('textarea');
const price = async (page: Page, portal: string) => (await openPortal(page, portal)).locator('input[type="number"]');

test.describe('Kanal-Karten', () => {
  test('Eigene Texte und Preise überstehen Neuladen, Neu erzeugen und Zielwechsel', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);

    // Speichern: „Als kopiert markieren“ legt alle drei Karten an.
    await (await title(page, 'Kleinanzeigen')).fill('Eigener Titel');
    await (await text(page, 'Kleinanzeigen')).fill('Mein eigener Text.');
    await (await price(page, 'Kleinanzeigen')).fill('27.50');
    await (await price(page, 'eBay')).fill('31.00');
    await page.getByLabel('Startpreis in Euro').fill('30');
    await (await openPortal(page, 'Kleinanzeigen')).getByRole('button', { name: 'Als kopiert markieren' }).click();
    await expect((await openPortal(page, 'Kleinanzeigen')).getByRole('button', { name: 'Online bestätigen' })).toBeVisible();

    // Neuladen: gespeicherte Karten kommen zurück, nichts wird neu erzeugt.
    const generated: string[] = [];
    page.on('request', (request) => {
      if (/\/generate-(title|description)/.test(request.url())) generated.push(request.url());
    });
    await page.reload();
    await expect(await title(page, 'Kleinanzeigen')).toHaveValue('Eigener Titel');
    await expect(await text(page, 'Kleinanzeigen')).toHaveValue('Mein eigener Text.');
    await expect(await price(page, 'Kleinanzeigen')).toHaveValue('27.50');
    await expect(await price(page, 'eBay')).toHaveValue('31.00');
    await expect(await price(page, 'Vinted')).toHaveValue('30.00');
    expect(generated).toEqual([]);

    const expectPricesKept = async () => {
      await expect(await title(page, 'eBay')).not.toHaveValue('Wird ersetzt');
      await expect(await price(page, 'Kleinanzeigen')).toHaveValue('27.50');
      await expect(await price(page, 'eBay')).toHaveValue('31.00');
      await expect(await price(page, 'Vinted')).toHaveValue('30.00');
    };

    // Neu erzeugen ersetzt den Text im Entwurf, nicht den Preis.
    await (await title(page, 'eBay')).fill('Wird ersetzt');
    await page.getByRole('button', { name: 'Neu erzeugen' }).click();
    await expectPricesKept();

    // Dasselbe beim Wechsel des Verkaufsziels.
    await (await title(page, 'eBay')).fill('Wird ersetzt');
    await page.getByLabel('Verkaufsziel').selectOption('FAST_SALE');
    await expectPricesKept();

    // Auch der nächste Speichervorgang behält die Preise.
    await page.getByRole('button', { name: 'Änderungen speichern' }).click();
    await expect(page.getByText('Texte gespeichert')).toBeVisible();
    await page.reload();
    await expectPricesKept();
  });
});
