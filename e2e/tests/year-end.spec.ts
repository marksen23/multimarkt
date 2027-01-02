import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test.describe('Jahresabschluss', () => {
  test('Zähler folgt dem Jahr, das ZIP enthält Ausgaben und Belege', async ({ page }) => {
    const note = `Kartons ä ${Date.now()}`;
    await signIn(page);
    await page.goto('/verkaeufe');
    const counter = page.getByRole('region', { name: 'Plattform-Zähler' });
    // Das Jahr kommt vom Server (Europe/Berlin), nicht von der Uhr des Testrechners.
    const heading = await counter.getByText(/^Plattform-Zähler \d{4}$/).innerText();
    const lastYear = Number(heading.slice(-4)) - 1;
    await page.getByRole('tab', { name: 'Letztes Jahr' }).click();
    await expect(counter.getByText(`Plattform-Zähler ${lastYear}`)).toBeVisible();

    await page.getByRole('region', { name: 'Ausgaben' }).getByRole('button', { name: 'Ausgabe', exact: true }).click();
    const create = page.getByRole('dialog', { name: 'Neue Ausgabe' });
    await create.getByLabel('Betrag (€)').fill('7,30');
    await create.getByLabel('Datum').fill(`${lastYear}-06-15`);
    await create.getByLabel('Notiz (optional)').fill(note);
    await create
      .locator('input[type=file]')
      .setInputFiles({ name: 'Quittung.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 e2e') });
    await create.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByRole('region', { name: 'Ausgaben' }).getByRole('button', { name: note })).toBeVisible();

    await page.getByRole('region', { name: 'Unterlagen' }).getByText('Unterlagen', { exact: true }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Unterlagen als ZIP' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(`unterlagen-${lastYear}-01-01_${lastYear}-12-31.zip`);
    const script =
      'import json,sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); print(json.dumps({n: z.read(n).decode("utf-8","replace") for n in z.namelist()}))';
    const files = JSON.parse(
      execFileSync('python3', ['-c', script, (await download.path())!], {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      }),
    ) as Record<string, string>;
    const receipt = `belege/ausgaben/${lastYear}-06-15 ${note} - Quittung.pdf`;
    expect(files[receipt]).toBe('%PDF-1.4 e2e');
    expect(files['ausgaben.csv']).toContain(`15.06.${lastYear};Verpackung;${note};7,30;${receipt}`);
    expect(files['verkaeufe.csv']).toContain('Datum;Artikel;Kanal');
  });
});
