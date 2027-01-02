import { expect, test } from '@playwright/test';
import { createReadyItem, signIn } from './helpers';

test.describe('Was sich lohnt', () => {
  test('Ein Verkauf zählt mit seinem Gewinn bei der Warenart', async ({ page }) => {
    const headers = { Authorization: `Bearer ${process.env.APP_ACCESS_TOKEN ?? 'e2e-not-a-secret'}` };
    // Die Stub-Analyse vergibt „Sonstiges“.
    const other = async () => {
      const response = await page.request.get('/api/sales?period=this_month', { headers });
      expect(response.ok()).toBe(true);
      const { data } = (await response.json()) as {
        data: { categories: { category: string; salesCount: number; netProfitEur: number | null }[] };
      };
      const entry = data.categories.find(({ category }) => category === 'Sonstiges');
      return { count: entry?.salesCount ?? 0, profit: entry?.netProfitEur ?? 0 };
    };

    await signIn(page);
    const before = await other();
    await createReadyItem(page);
    const id = new URL(page.url()).pathname.split('/').pop()!;
    const purchase = await page.request.patch(`/api/items/${id}/purchase`, { headers, data: { price: 10 } });
    expect(purchase.ok()).toBe(true);
    await page.reload();
    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Als verkauft markieren' }).click();
    await page.getByLabel('Verkaufspreis €').fill('25,00');
    await page.getByRole('button', { name: 'Verkauf speichern' }).click();
    await expect(page.getByText('25,00 €').first()).toBeVisible();

    const after = await other();
    expect(after.count).toBe(before.count + 1);
    expect(after.profit).toBeGreaterThan(before.profit);

    await page.goto('/verkaeufe');
    const section = page.getByRole('region', { name: 'Was sich lohnt' });
    await section.getByText('Was sich lohnt', { exact: true }).click();
    const row = section.getByRole('row', { name: /^Sonstiges/ });
    await expect(row.getByRole('cell').nth(1)).toHaveText(String(after.count));
  });
});
