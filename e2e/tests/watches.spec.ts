import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

const watch = {
  id: '11111111-1111-4111-8111-111111111111',
  keywords: 'Lampe rot',
  minPriceEur: null,
  maxPriceEur: 49.5,
  lastCheckedAt: '2026-12-28T08:00:00.000Z',
  lastError: null,
  offerCount: 1,
};
const offer = {
  id: '22222222-2222-4222-8222-222222222222',
  listingId: 'v1|1|0',
  title: 'Rote Lampe',
  priceEur: 24.99,
  shippingKnown: true,
  url: 'https://www.ebay.de/itm/1',
  condition: 'Gebraucht',
  foundAt: '2026-12-28T08:00:00.000Z',
};

test.describe('Suchaufträge', () => {
  test('Ohne eBay-Schlüssel sagt der Server, was fehlt', async ({ page }) => {
    await signIn(page);
    await page.goto('/ankauf');
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Neuer Suchauftrag' });
    await sheet.getByLabel('Suchbegriff').fill('Lampe rot');
    await sheet.getByLabel('Höchstpreis (€)').fill('49,50');
    await sheet.getByRole('button', { name: 'Suchauftrag anlegen' }).click();
    await expect(sheet.getByText(/fehlen die eBay-Schlüssel/)).toBeVisible();
  });

  /** eBay braucht echte Schlüssel, deshalb antwortet hier ein Ersatz für den Server. */
  test('Anlegen, Angebot sehen, über die Mitteilung öffnen und löschen', async ({ page }) => {
    let rows: object[] = [];
    let sent: unknown;
    await page.route('**/api/ankauf/watches', (route) => {
      if (route.request().method() === 'POST') {
        sent = route.request().postDataJSON();
        rows = [watch];
        return route.fulfill({ status: 201, json: { data: watch } });
      }
      return route.fulfill({ json: { data: rows } });
    });
    await page.route(`**/api/ankauf/watches/${watch.id}/offers`, (route) => route.fulfill({ json: { data: [offer] } }));
    await page.route(`**/api/ankauf/watches/${watch.id}`, (route) => {
      rows = [];
      return route.fulfill({ json: { data: { removed: true } } });
    });

    await signIn(page);
    await page.goto('/ankauf');
    await page.getByLabel('Suchbegriff').fill('Lampe rot');
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Neuer Suchauftrag' });
    await expect(sheet.getByLabel('Suchbegriff')).toHaveValue('Lampe rot');
    await sheet.getByLabel('Höchstpreis (€)').fill('49,50');
    await sheet.getByRole('button', { name: 'Suchauftrag anlegen' }).click();
    await expect(page.getByText('Rote Lampe', { exact: true })).toBeVisible();
    expect(sent).toEqual({ keywords: 'Lampe rot', maxPriceEur: 49.5, minPriceEur: null });

    await page.goto(`/ankauf?auftrag=${watch.id}`);
    await expect(page.getByText('Rote Lampe', { exact: true })).toBeVisible();
    await expect(page.getByText(/Preis mit Versand/)).toBeVisible();
    await page.getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByText('Lampe rot')).toHaveCount(0);
  });
});
