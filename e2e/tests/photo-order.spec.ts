import path from 'node:path';
import { expect, test } from '@playwright/test';
import { createReadyItem, signIn } from './helpers';

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'item.jpg');

test.describe('Fotos ordnen und löschen', () => {
  test('Foto verschieben, zum Titelbild machen und löschen', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);
    const id = new URL(page.url()).pathname.split('/').pop()!;
    const token = process.env.APP_ACCESS_TOKEN ?? 'e2e-not-a-secret';
    const headers = { Authorization: `Bearer ${token}` };
    const photoIds = async () => {
      const response = await page.request.get(`/api/items/${id}`, { headers });
      expect(response.ok()).toBe(true);
      return ((await response.json()) as { data: { photos: { id: string }[] } }).data.photos.map((photo) => photo.id);
    };

    // Ein einzelnes Foto lässt sich nicht löschen.
    await page.getByRole('button', { name: 'Foto 1 vergrößern' }).click();
    const gallery = page.getByRole('dialog', { name: 'Fotogalerie' });
    await expect(gallery).toBeVisible();
    await expect(gallery.getByRole('button', { name: 'Löschen' })).toHaveCount(0);
    await gallery.getByRole('button', { name: 'Schließen' }).click();

    const input = page.locator('input[type="file"][capture]');
    for (const count of [2, 3]) {
      await input.setInputFiles(FIXTURE);
      await expect(page.getByRole('button', { name: `Foto ${count} vergrößern` })).toBeVisible();
    }
    const [a, b, c] = await photoIds();

    // Die Ansicht bleibt beim verschobenen Foto.
    await page.getByRole('button', { name: 'Foto 3 vergrößern' }).click();
    await expect(gallery.getByText('3 / 3')).toBeVisible();
    await gallery.getByRole('button', { name: 'Nach vorn' }).click();
    await expect(gallery.getByText('2 / 3')).toBeVisible();
    expect(await photoIds()).toEqual([a, c, b]);

    await gallery.getByRole('button', { name: 'Titelbild', exact: true }).click();
    await expect(gallery.getByText('1 / 3')).toBeVisible();
    expect(await photoIds()).toEqual([c, a, b]);

    await gallery.getByRole('button', { name: 'Löschen' }).click();
    const sheet = page.getByRole('dialog', { name: 'Foto löschen?' });
    await sheet.getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByText('Foto gelöscht.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Foto 3 vergrößern' })).toHaveCount(0);
    expect(await photoIds()).toEqual([a, b]);
  });
});
