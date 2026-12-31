import { expect, test } from '@playwright/test';
import { createReadyItem, signIn } from './helpers';

test.describe('Reservierung', () => {
  test('Reservieren, auf Heute erinnert werden, verlängern, freigeben und als Käufer übernehmen', async ({ page }) => {
    const name = `Anna ${Date.now()}`;
    await signIn(page);
    await createReadyItem(page);
    const itemUrl = page.url();
    const box = page.locator('details', { has: page.locator('summary', { hasText: 'Reservierung' }) });
    const until = box.getByLabel('Bis einschließlich');

    await box.locator('summary').click();
    await expect(box.getByRole('button', { name: 'Reservieren' })).toBeDisabled();
    const later = await until.inputValue();
    await until.fill((await until.getAttribute('min'))!);
    await box.getByLabel('Für').fill(name);
    await box.getByRole('button', { name: 'Reservieren' }).click();
    await expect(page.getByText(`Reserviert für ${name}, nur noch heute`)).toBeVisible();

    await page.goto('/bestand');
    await page.getByLabel('Artikel suchen').fill(name);
    await expect(page.getByRole('link').filter({ hasText: 'Reserviert' })).toHaveCount(1);

    // Am letzten Tag steht sie auf Heute, nach dem Verlängern nicht mehr.
    await page.goto('/');
    const due = page.getByRole('region', { name: 'Reservierung läuft ab' });
    await expect(due.getByText(name)).toBeVisible();
    await page.goto(itemUrl);
    await box.locator('summary').click();
    await until.fill(later);
    await box.getByRole('button', { name: 'Reservierung ändern' }).click();
    await expect(page.getByText(`Reserviert für ${name} bis ${later.split('-').reverse().join('.')}`)).toBeVisible();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
    await expect(page.getByText('Verkauft', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(name)).toHaveCount(0);

    // Beim Verkauf steht der Name schon als Käufer da.
    await page.goto(itemUrl);
    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Als verkauft markieren' }).click();
    await expect(page.getByRole('dialog', { name: 'Verkauft' }).locator(`input[value="${name}"]`)).toHaveCount(1);
    await page.keyboard.press('Escape');

    await box.locator('summary').click();
    await until.fill((await until.getAttribute('min'))!);
    await box.getByRole('button', { name: 'Reservierung ändern' }).click();
    await expect(page.getByText(`Reserviert für ${name}, nur noch heute`)).toBeVisible();
    await page.goto('/');
    await due.locator('div', { hasText: name, has: page.getByRole('button', { name: 'Freigeben' }) }).last()
      .getByRole('button', { name: 'Freigeben' }).click();
    await expect(page.getByText('Artikel ist wieder frei.')).toBeVisible();
    await expect(page.getByText(name)).toHaveCount(0);
    await page.goto(itemUrl);
    await expect(box.locator('summary')).toContainText('keine');
  });
});
