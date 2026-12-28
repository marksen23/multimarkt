import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { signIn } from './helpers';

test.describe('Ausgaben', () => {
  test('Anlegen, ändern, sichern und löschen', async ({ page }) => {
    const note = `Kartons ${Date.now()}`;
    await signIn(page);
    await page.goto('/verkaeufe');
    const section = page.getByRole('region', { name: 'Ausgaben' });
    const row = section.getByRole('button', { name: note });

    await section.getByRole('button', { name: 'Ausgabe', exact: true }).click();
    const create = page.getByRole('dialog', { name: 'Neue Ausgabe' });
    await expect(create.getByRole('button', { name: 'Speichern' })).toBeDisabled();
    await create.getByLabel('Betrag (€)').fill('1.012,50');
    await create.getByLabel('Notiz (optional)').fill(note);
    await create.getByRole('button', { name: 'Speichern' }).click();
    await expect(row).toContainText('1.012,50 €');
    await expect(page.getByRole('region', { name: 'Kennzahlen' }).getByText('Gewinn nach Ausgaben')).toBeVisible();

    await row.click();
    const change = page.getByRole('dialog', { name: 'Ausgabe ändern' });
    await expect(change.getByLabel('Betrag (€)')).toHaveValue('1.012,50');
    await change.getByLabel('Betrag (€)').fill('8,40');
    await change.getByLabel('Art').selectOption({ label: 'Fahrtkosten' });
    await change.getByRole('button', { name: 'Speichern' }).click();
    await expect(row).toContainText('8,40 €');
    await expect(row).toContainText('Fahrtkosten');

    await page.goto('/sicherung');
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Sicherung herunterladen' }).click();
    const backup = JSON.parse(readFileSync((await (await downloadPromise).path())!, 'utf8')) as { expenses: unknown[] };
    expect(backup.expenses).toContainEqual(expect.objectContaining({ note, amountEur: 8.4, category: 'Fahrtkosten' }));

    // Mit einem Datum außerhalb des Zeitraums verschwindet die Zeile, und die App sagt es.
    await page.goto('/verkaeufe');
    await row.click();
    await change.getByLabel('Datum').fill('2020-02-03');
    await change.getByRole('button', { name: 'Speichern' }).click();
    await expect(section.getByText(/Gespeichert mit Datum 03\.02\.2020/)).toBeVisible();
    await expect(row).toHaveCount(0);

    await page.getByRole('tab', { name: 'Alle' }).click();
    if (await section.getByRole('button', { name: /^Alle \d+ zeigen$/ }).isVisible()) {
      await section.getByRole('button', { name: /^Alle \d+ zeigen$/ }).click();
    }
    await row.click();
    await change.getByRole('button', { name: 'Ausgabe löschen' }).click();
    await expect(row).toHaveCount(0);
  });
});
