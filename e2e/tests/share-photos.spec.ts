import { expect, test, type Page } from '@playwright/test';
import { createReadyItem, signIn } from './helpers';

type Shared = { name: string; type: string; head: number[] }[];
type ShareWindow = Window & { shared: Shared[]; refuseShare: number };

const kleinanzeigen = (page: Page) =>
  page
    .getByRole('link', { name: 'Portal öffnen' })
    .locator('xpath=../..')
    .filter({ has: page.getByText('Kleinanzeigen', { exact: true }) });

const shared = (page: Page) => page.evaluate(() => (window as unknown as ShareWindow).shared);

/** Das echte Teilen-Menü gehört dem Betriebssystem; hier nimmt ein Ersatz die Dateien an. */
async function stubShareMenu(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as ShareWindow;
    w.shared = [];
    w.refuseShare = 0;
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async ({ files }: { files: File[] }) => {
        if (w.refuseShare > 0) {
          w.refuseShare -= 1;
          throw new DOMException('', 'NotAllowedError');
        }
        w.shared.push(
          await Promise.all(
            files.map(async (f) => ({
              name: f.name,
              type: f.type,
              head: [...new Uint8Array(await f.arrayBuffer())].slice(0, 2),
            })),
          ),
        );
      },
    });
  });
}

test.describe('Fotos teilen', () => {
  test('Teilen-Menü bekommt die Fotos, notfalls nach einem zweiten Tipp', async ({ page }) => {
    await stubShareMenu(page);
    await signIn(page);
    await createReadyItem(page);

    const photo = { name: '01.jpg', type: 'image/jpeg', head: [0xff, 0xd8] };
    await kleinanzeigen(page).getByRole('button', { name: 'Fotos teilen' }).click();
    await expect.poll(() => shared(page)).toEqual([[photo]]);

    await page.evaluate(() => {
      (window as unknown as ShareWindow).refuseShare = 1;
    });
    await kleinanzeigen(page).getByRole('button', { name: 'Fotos teilen' }).click();
    const again = kleinanzeigen(page).getByRole('button', { name: 'Fotos geladen, jetzt teilen' });
    await expect(again).toBeVisible();
    await again.click();
    await expect.poll(() => shared(page)).toEqual([[photo], [photo]]);
    await expect(kleinanzeigen(page).getByRole('button', { name: 'Fotos teilen' })).toBeVisible();
  });

  test('Ohne Teilen-Menü bleibt nur das ZIP', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
    });
    await signIn(page);
    await createReadyItem(page);

    await expect(kleinanzeigen(page).getByRole('button', { name: 'Fotos als ZIP' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fotos teilen' })).toHaveCount(0);
  });
});
