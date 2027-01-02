import { expect, test } from '@playwright/test';
import { createReadyItem, openPortal, portalCard, signIn } from './helpers';

test.describe('Design, Etappe B: Seite „Bereit“', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('Preis und erster Kopierknopf stehen oben, Versand und Vorlage sind zugeklappt', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);
    const first = page.getByRole('button', { name: 'Alles kopieren' });
    await expect(first).toHaveCount(1);
    await expect(first).toBeVisible({ timeout: 30_000 });

    const top = (locator: typeof first) => locator.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    const price = await top(page.getByLabel('Startpreis in Euro'));
    const copy = await top(first);
    const shipping = await top(page.getByText('Versand und Vorlage', { exact: true }));
    expect(price).toBeLessThan(844);
    expect(copy).toBeLessThan(2 * 844);
    expect(price).toBeLessThan(copy);
    expect(copy).toBeLessThan(shipping);
    await expect(page.getByLabel('Vorlage wählen')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Logistik speichern' })).toBeHidden();
  });

  test('Offener Versand führt zum Formular, nach dem Speichern lassen sich die Texte neu erzeugen', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);
    await page.getByRole('button', { name: 'Jetzt festlegen' }).click();
    const save = page.getByRole('button', { name: 'Logistik speichern' });
    await expect(save).toBeVisible();
    const choice = page.getByRole('group', { name: 'Abholung oder Versand' });
    await choice.getByRole('button', { name: 'Abholung' }).click();
    await save.click();

    await expect(page.getByRole('button', { name: 'Jetzt festlegen' })).toHaveCount(0);
    const renew = page.getByRole('button', { name: 'Texte neu erzeugen' });
    await renew.click();
    await expect(renew).toHaveCount(0);
    await expect((await openPortal(page, 'Kleinanzeigen')).locator('textarea')).toHaveValue(/Nur Abholung/);
  });

  test('Foto-Optionen stehen in der großen Ansicht, nicht unter dem Foto', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);
    await expect(page.getByLabel('Aufnahme für Foto 1')).toHaveCount(0);
    await page.getByRole('button', { name: 'Foto 1 vergrößern' }).click();
    const gallery = page.getByRole('dialog', { name: 'Fotogalerie' });
    await gallery.getByLabel('Aufnahme für Foto 1').selectOption('WHOLE');
    await gallery.getByRole('button', { name: 'Schließen' }).click();
    await page.reload();
    await page.getByRole('button', { name: 'Foto 1 vergrößern' }).click();
    await expect(gallery.getByLabel('Aufnahme für Foto 1')).toHaveValue('WHOLE');
  });

  test('Nur eine Portal-Karte ist offen, Eingaben bleiben beim Wechsel stehen', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);
    const kleinanzeigen = await openPortal(page, 'Kleinanzeigen');
    await kleinanzeigen.locator('textarea').fill('Mein eigener Text.');

    await openPortal(page, 'eBay');
    await expect(page.getByRole('button', { name: 'Alles kopieren' })).toHaveCount(1);
    await expect(portalCard(page, 'Kleinanzeigen').locator('textarea')).toHaveCount(0);

    await openPortal(page, 'Kleinanzeigen');
    await expect(kleinanzeigen.locator('textarea')).toHaveValue('Mein eigener Text.');
  });
});
