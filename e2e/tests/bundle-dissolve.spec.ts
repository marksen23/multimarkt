import { expect, test } from '@playwright/test';
import { createReadyItem, signIn } from './helpers';

test.describe('Bundle auflösen', () => {
  test('Artikel sind nach dem Auflösen wieder bereit', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);
    const itemPath = new URL(page.url()).pathname;
    const title = `Auflösen ${Date.now()}`;

    await page.goto('/bundles/new');
    await page.getByPlaceholder(/Titel/).fill(title);
    const boxes = page.getByRole('checkbox');
    await expect(boxes.first()).toBeVisible();
    await boxes.first().check();
    await page.getByRole('button', { name: /Bundle anlegen \(1/ }).click();

    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    const memberLink = page.locator('section[aria-label^="Enthaltene Artikel"] a');
    await expect(memberLink).toHaveCount(1);
    const memberPath = await memberLink.getAttribute('href');

    await page.getByRole('button', { name: 'Bundle auflösen' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Auflösen' }).click();
    await expect(page.getByText('Storniert').first()).toBeVisible();
    await expect(memberLink).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Bundle auflösen' })).toHaveCount(0);

    await page.goto(memberPath ?? itemPath);
    await expect(page.getByText('Bereit', { exact: true })).toBeVisible();
  });
});
