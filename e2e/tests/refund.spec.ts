import { expect, test } from '@playwright/test';
import { TITLE, createReadyItem, signIn } from './helpers';

test.describe('Retoure und Erstattung', () => {
  test('Teilerstattung, dann volle Retoure zurück ins Lager', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);

    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Als verkauft markieren' }).click();
    await page.getByLabel('Verkaufspreis €').fill('25,00');
    await page.getByRole('button', { name: 'Verkauf speichern' }).click();
    await expect(page.getByText('25,00 €').first()).toBeVisible({ timeout: 15_000 });

    // Echte Gebühr nachtragen; erst dann kann ein Teil davon zurückkommen.
    await page.getByText('Echte Gebühr und Versand').click();
    await page.getByLabel('Gebühr € · echt').fill('2,50');
    await page.getByLabel('Versand € · echt').fill('0');
    await page.getByRole('button', { name: 'Beträge speichern' }).click();
    await expect(page.getByText('Gebühr echt · Versand echt')).toBeVisible();

    // Teilerstattung: der Verkauf bleibt, der Erlös sinkt.
    await page.getByText('Retoure oder Erstattung').click();
    await page.getByLabel('Betrag €').fill('5,00');
    await page.getByLabel('Gebühr zurück €').fill('0,50');
    await page.getByRole('button', { name: 'Erstattung speichern' }).click();
    await expect(page.getByText('Teilerstattung 5,00 €.', { exact: false })).toBeVisible();
    await expect(page.getByText(/Erstattung 5,00 € am .* · Gebühr zurück 0,50 € · teilweise/)).toBeVisible();

    // Volle Retoure über den Rest, Artikel zurück ins Lager.
    const refundBox = page.locator('details', { hasText: 'Retoure oder Erstattung' });
    if (!(await refundBox.evaluate((el) => (el as HTMLDetailsElement).open))) {
      await page.getByText('Retoure oder Erstattung').click();
    }
    // Das Label umschließt das Select, sein Name enthält die Optionen.
    await refundBox.locator('select').selectOption('full');
    await expect(page.getByLabel('Betrag €')).toHaveValue('20');
    await page.getByLabel('Artikel zurück ins Lager.').check();
    await page.getByRole('button', { name: 'Erstattung speichern' }).click();
    await expect(page.getByText('Bereit', { exact: true }).first()).toBeVisible({ timeout: 15_000 });

    await page.goto('/verkaeufe');
    await page.getByRole('tab', { name: 'Alle' }).click();
    await expect(page.getByRole('link', { name: TITLE }).first()).toBeVisible();
    // Andere Verkäufe heißen genauso, deshalb die Zeile mit der Retoure. Am Desktop
    // stehen ihre Einzelheiten hinter „Anpassen“.
    const row = page.getByRole('listitem').filter({ hasText: 'Volle Retoure.' }).first();
    await row.getByRole('button', { name: `${TITLE} anpassen` }).click();
    await expect(row.getByText(/Volle Retoure\./)).toBeVisible();
    await expect(row.getByText(/Der Artikel ist zurück im Lager\./)).toBeVisible();
  });
});
