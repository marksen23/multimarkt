import { expect, test } from '@playwright/test';
import { TITLE, createReadyItem, signIn } from './helpers';

// Der Service Worker würde Dateien aus seinem Vorrat liefern, an den Sperren der Tests vorbei.
test.use({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } });

const PHONE = { width: 390, height: 844 };

test.describe('Desktop und Technik', () => {
  test('Bestand ist am Desktop eine Tabelle, der Artikel hat zwei Spalten', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);

    const photo = page.getByText('Titelbild').first();
    const price = page.getByText('Startpreis', { exact: true });
    await expect(price).toBeVisible({ timeout: 30_000 });
    const left = (await photo.boundingBox())!;
    const right = (await price.boundingBox())!;
    expect(right.x).toBeGreaterThan(left.x + 300);
    expect(Math.abs(right.y - left.y)).toBeLessThan(60);

    await page.setViewportSize(PHONE);
    const above = (await photo.boundingBox())!;
    const below = (await price.boundingBox())!;
    expect(below.y).toBeGreaterThan(above.y + 60);
    expect(Math.abs(below.x - above.x)).toBeLessThan(60);

    await page.goto('/bestand');
    const head = page.getByText('Kanäle', { exact: true });
    const row = page.getByRole('link', { name: TITLE }).first();
    await expect(row).toBeVisible();
    await expect(head).toBeHidden();

    for (const width of [1024, 1280]) {
      await page.setViewportSize({ width, height: 720 });
      await expect(head).toBeVisible();
      expect((await row.boundingBox())!.height).toBeLessThan(80);
      const status = (await page.getByText('Status', { exact: true }).boundingBox())!;
      const badge = (await row.getByText('Bereit', { exact: true }).boundingBox())!;
      expect(Math.abs(status.x - badge.x)).toBeLessThan(2);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });

  test('Die App lädt nichts von fremden Servern, auch nicht die Schrift', async ({ page, baseURL }) => {
    const foreign: string[] = [];
    page.on('request', (request) => {
      const { protocol, host } = new URL(request.url());
      if (protocol.startsWith('http') && host !== new URL(baseURL!).host) foreign.push(request.url());
    });
    await signIn(page);
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((font) => font.status === 'loaded').map((font) => font.family);
    });
    expect(loaded.join()).toContain('Inter Variable');
    expect(foreign).toEqual([]);
  });

  test('Fehlt die Datei einer Seite nach einem Deploy, lädt die App einmal neu', async ({ page }) => {
    await signIn(page);
    await page.route('**/assets/SalesPage-*.js', (route) => route.abort(), { times: 1 });
    await page.locator('aside').getByRole('link', { name: 'Verkäufe' }).click();
    await expect(page.getByRole('heading', { name: 'Verkäufe & Gewinn' })).toBeVisible();
  });

  test('Bleibt die Datei weg, steht da ein Hinweis, und andere Seiten gehen weiter', async ({ page }) => {
    await signIn(page);
    let attempts = 0;
    await page.route('**/assets/SalesPage-*.js', (route) => {
      attempts += 1;
      return route.abort();
    });
    const menu = page.locator('aside');
    await menu.getByRole('link', { name: 'Verkäufe' }).click();
    await expect.poll(() => attempts).toBe(2);
    await expect(page.getByText('Die Seite lädt gerade nicht')).toBeVisible();
    await page.waitForTimeout(1000);
    expect(attempts).toBe(2);

    await menu.getByRole('link', { name: 'Bestand' }).click();
    await expect(page.getByRole('heading', { name: 'Bestand' })).toBeVisible();

    await page.unroute('**/assets/SalesPage-*.js');
    await page.goto('/verkaeufe');
    await expect(page.getByRole('heading', { name: 'Verkäufe & Gewinn' })).toBeVisible();
  });
});
