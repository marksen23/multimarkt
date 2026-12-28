import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createReadyItem, signIn } from './helpers';

const photo = join(__dirname, '../fixtures/item.jpg');
const pdf = { name: 'Rechnung März.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 e2e') };

test.describe('Belege', () => {
  test('An einer Ausgabe: Foto beim Anlegen, PDF danach, ansehen und löschen', async ({ page }) => {
    const note = `Beleg ${Date.now()}`;
    await signIn(page);
    await page.goto('/verkaeufe');
    const section = page.getByRole('region', { name: 'Ausgaben' });
    const row = section.getByRole('button', { name: note });

    await section.getByRole('button', { name: 'Ausgabe', exact: true }).click();
    const create = page.getByRole('dialog', { name: 'Neue Ausgabe' });
    await create.getByLabel('Betrag (€)').fill('4,20');
    await create.getByLabel('Notiz (optional)').fill(note);
    await create.locator('input[type=file]').setInputFiles(photo);
    await create.getByRole('button', { name: 'Speichern' }).click();
    await expect(row).toContainText('1 Beleg');

    await row.click();
    const edit = page.getByRole('dialog', { name: 'Ausgabe ändern' });
    const receipts = edit.getByRole('group', { name: 'Belege' });
    await receipts.getByRole('button', { name: /^item\.jpg \d/ }).click();
    const viewer = page.getByRole('dialog', { name: 'item.jpg' });
    await expect.poll(() => viewer.getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    // Escape schließt nur das Bild.
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
    await expect(edit).toBeVisible();

    await receipts.locator('input[type=file]').setInputFiles(pdf);
    const pdfRow = receipts.getByRole('button', { name: /^Rechnung März\.pdf \d/ });
    await expect(pdfRow).toBeVisible();
    const downloadPromise = page.waitForEvent('download');
    await pdfRow.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(pdf.name);
    expect(readFileSync((await download.path())!, 'utf8')).toBe('%PDF-1.4 e2e');

    await receipts.locator('input[type=file]').setInputFiles({ ...pdf, buffer: Buffer.from('<html>') });
    await expect(receipts.getByText(/lässt sich nicht lesen/)).toBeVisible();

    await receipts.getByRole('button', { name: 'item.jpg löschen' }).click();
    await receipts.getByRole('button', { name: 'Löschen?' }).click();
    await expect(receipts.getByRole('button', { name: /^item\.jpg/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(row).toContainText('1 Beleg');
  });

  test('Schlägt der Beleg beim Anlegen fehl, bleibt die Ausgabe und wird nicht doppelt angelegt', async ({ page }) => {
    const note = `Fehlbeleg ${Date.now()}`;
    await signIn(page);
    await page.goto('/verkaeufe');
    const section = page.getByRole('region', { name: 'Ausgaben' });
    await section.getByRole('button', { name: 'Ausgabe', exact: true }).click();
    const create = page.getByRole('dialog', { name: 'Neue Ausgabe' });
    await create.getByLabel('Betrag (€)').fill('3');
    await create.getByLabel('Notiz (optional)').fill(note);
    await create.locator('input[type=file]').setInputFiles({ ...pdf, buffer: Buffer.from('kaputt') });
    await create.getByRole('button', { name: 'Speichern' }).click();
    const edit = page.getByRole('dialog', { name: 'Ausgabe ändern' });
    await expect(edit.getByText(/Die Ausgabe ist gespeichert, der Beleg nicht/)).toBeVisible();
    await edit.getByRole('button', { name: 'Speichern' }).click();
    await expect(edit).toHaveCount(0);
    await expect(section.getByRole('button', { name: note })).toHaveCount(1);
  });

  test('Am Einkauf eines Artikels bleibt der Beleg nach dem Neuladen', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);
    const purchase = page.locator('details', { has: page.locator('summary', { hasText: 'Einkauf' }) });
    await purchase.locator('summary').click();
    await purchase.locator('input[type=file]').setInputFiles(pdf);
    await expect(purchase.getByRole('button', { name: /^Rechnung März\.pdf \d/ })).toBeVisible();
    await page.reload();
    await purchase.locator('summary').click();
    await expect(purchase.getByRole('button', { name: /^Rechnung März\.pdf \d/ })).toBeVisible();
  });
});
