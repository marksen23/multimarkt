import { expect, test } from '@playwright/test';
import { createReadyItem, signIn } from './helpers';

test.describe('Gebundenes Geld', () => {
  test('Einkaufspreis eines unverkauften Artikels steht mit Liegezeit auf der Kontoseite', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);
    const itemPath = new URL(page.url()).pathname;
    const card = page.getByRole('region', { name: 'Gebundenes Geld' });
    const row = card.locator(`a[href="${itemPath}"]`);

    await page.goto('/account');
    await expect(card).toBeVisible();
    await expect(row).toHaveCount(0);

    // Weit zurück, damit der Artikel auch neben anderen Testdaten oben steht.
    await page.goto(itemPath);
    await page.locator('details', { has: page.locator('summary', { hasText: 'Einkauf' }) }).locator('summary').click();
    await page.getByLabel('Einkaufspreis in Euro').fill('12,50');
    await page.getByLabel('Einkaufsdatum').fill('2020-01-01');
    await page.getByRole('button', { name: 'Einkauf speichern' }).click();
    await expect(page.getByText('Einkauf gespeichert.')).toBeVisible();

    await page.goto('/account');
    await expect(row).toContainText('12,50 €');
    await expect(row).toContainText(/\d{4} Tage/);
    await row.click();
    await expect(page).toHaveURL(new RegExp(`${itemPath}$`));
  });

  test('Fehlender Einkaufspreis lässt sich in der Liste nachtragen', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);
    const itemPath = new URL(page.url()).pathname;

    await page.goto('/account');
    await page.getByRole('link', { name: 'Einkaufspreise nachtragen' }).click();
    await expect(page.getByRole('heading', { name: 'Einkaufspreise' })).toBeVisible();
    const link = page.locator(`a[href="${itemPath}"]`);
    const row = link.locator('..');
    const save = row.getByRole('button', { name: 'Speichern' });

    await row.getByRole('textbox').fill('1.234,50');
    await expect(save).toBeDisabled();
    await row.getByRole('textbox').fill('7,30');
    await save.click();
    await expect(page.getByText('Einkaufspreis gespeichert.')).toBeVisible();
    await expect(link).toHaveCount(0);

    await page.goto(itemPath);
    await expect(page.locator('summary', { hasText: 'Einkauf' })).toContainText('7,30 €');
  });
});
