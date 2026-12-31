import { expect, test } from '@playwright/test';
import { createReadyItem, signIn, TITLE } from './helpers';

test.describe('Nachrichten an Käufer', () => {
  test('Texte folgen dem Artikel: zu haben, reserviert, verkauft, verschickt', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await signIn(page);
    await createReadyItem(page);
    const box = page.locator('details', { has: page.locator('summary', { hasText: 'Nachrichten an Käufer' }) });

    await box.locator('summary').click();
    await expect(box.getByLabel('Noch zu haben')).toHaveValue(new RegExp(`^Hallo, ja, „${TITLE}“ ist noch zu haben\\.`));

    const reservation = page.locator('details', { has: page.locator('summary', { hasText: 'Reservierung' }) });
    await reservation.locator('summary').click();
    await reservation.getByLabel('Für').fill('Anna');
    await reservation.getByRole('button', { name: 'Reservieren' }).click();
    await expect(box.getByLabel('An die Person mit der Reservierung')).toHaveValue(/^Hallo Anna, .* für dich reserviert\.$/);
    await expect(box.getByLabel('An alle anderen')).toHaveValue(/gerade reserviert/);

    // Anpassen und kopieren.
    await box.getByLabel('An alle anderen').fill('Leider schon weg.');
    await box.getByRole('button', { name: 'Nachricht kopieren' }).last().click();
    await expect(box.getByRole('button', { name: 'Nachricht kopiert' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Leider schon weg.');

    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Als verkauft markieren' }).click();
    await page.getByLabel('Verkaufspreis €').fill('25');
    await page.getByRole('button', { name: 'Verkauf speichern' }).click();
    await expect(box.locator('summary')).toContainText('Danke für den Kauf', { timeout: 15_000 });

    await page.getByLabel('Sendungsnummer (optional)').fill('00340434');
    await page.getByRole('button', { name: 'Verschickt', exact: true }).click();
    await expect(box.locator('summary')).toContainText('Verschickt');
    if (!(await box.getByLabel('Verschickt').isVisible())) await box.locator('summary').click();
    await expect(box.getByLabel('Verschickt')).toHaveValue(/^Hallo Anna, .*Die Sendungsnummer ist 00340434\./);
  });
});
