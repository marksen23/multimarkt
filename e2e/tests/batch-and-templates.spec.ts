import { expect, test } from '@playwright/test';
import path from 'node:path';
import { TITLE, createReadyItem, signIn } from './helpers';

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'item.jpg');

test.describe('Serienerfassung und Vorlagen', () => {
  test('Zwei Artikel nacheinander erfassen, die Analyse läuft im Hintergrund', async ({ page }) => {
    // Eindeutig, damit ein zweiter Lauf auf derselben Datenbank nicht mehr Treffer findet.
    const location = `Regal 2, Kiste ${Date.now()}`;
    await signIn(page);
    await page.goto('/new');
    await page.getByRole('button', { name: 'Serienerfassung' }).click();
    await expect(page.getByRole('heading', { name: 'Serienerfassung' })).toBeVisible();

    const gallery = page.locator('input[type="file"][multiple]');
    const series = page.getByRole('region', { name: 'Artikel dieser Serie' });
    const save = page.getByRole('button', { name: 'Speichern & nächster Artikel' });

    await gallery.setInputFiles(FIXTURE);
    await page.getByLabel('Einkaufspreis').fill('4,50');
    await page.getByLabel('Lagerort').fill(location);
    await save.click();
    await expect(page.getByText('1 Artikel in dieser Serie erfasst')).toBeVisible({ timeout: 30_000 });
    // Das Formular ist sofort wieder leer, der nächste Artikel kann kommen.
    await expect(page.getByLabel('Einkaufspreis')).toHaveValue('');
    await expect(save).toBeDisabled();
    // Der Lagerort bleibt für den nächsten Artikel stehen.
    await expect(page.getByLabel('Lagerort')).toHaveValue(location);

    await gallery.setInputFiles(FIXTURE);
    await save.click();
    await expect(page.getByText('2 Artikel in dieser Serie erfasst')).toBeVisible({ timeout: 30_000 });

    // Beide Analysen laufen im Hintergrund durch (Stub) und landen in der Prüfung.
    await expect(series.getByText('bereit', { exact: true })).toHaveCount(2, { timeout: 45_000 });
    await expect(series.getByRole('link', { name: TITLE })).toHaveCount(2);

    await series.getByRole('link', { name: TITLE }).first().click();
    await expect(page).toHaveURL(/\/items\/[^/?]+\?review=1/);
    await expect(page.getByText('Wie ist der Zustand?')).toBeVisible({ timeout: 15_000 });

    // Beide Artikel sind über den Lagerort auffindbar.
    await page.goto('/bestand');
    const search = page.getByRole('searchbox', { name: 'Artikel suchen' });
    await search.fill(location);
    const hits = page.getByRole('link', { name: location });
    await expect(hits).toHaveCount(2);

    // Am Artikel ändern: gespeichert, und die Suche nach dem alten Ort findet nur noch einen.
    await hits.first().click();
    await page.locator('summary', { hasText: 'Lagerort' }).click();
    await page.getByLabel('Lagerort', { exact: true }).fill(`Keller ${location}`);
    await page.getByRole('button', { name: 'Lagerort speichern' }).click();
    await expect(page.locator('summary', { hasText: `Keller ${location}` })).toBeVisible();
    await page.reload();
    await expect(page.locator('summary', { hasText: `Keller ${location}` })).toBeVisible();
    await page.goto('/bestand');
    await search.fill(`Keller ${location}`);
    await expect(page.getByRole('link', { name: location })).toHaveCount(1);
  });

  test('Vorlage anlegen und auf einen bereiten Artikel anwenden', async ({ page }) => {
    // Eindeutiger Name, damit ein zweiter Lauf auf derselben Datenbank nicht zwei Treffer findet.
    const name = `E2E Abholung ${Date.now()}`;
    await signIn(page);

    await page.goto('/vorlagen');
    await expect(page.getByRole('heading', { name: 'Vorlagen' })).toBeVisible();
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Lieferung').selectOption('pickup');
    await page.getByLabel('Abholhinweis').fill('Abholung in Musterstadt, abends');
    await page.getByLabel('Zahlungsart').fill('Bar bei Abholung');
    await page.getByLabel('Versandkosten €').fill('4,99');
    await page.getByRole('button', { name: 'Vorlage anlegen' }).click();
    await expect(page.getByText('Vorlage angelegt.')).toBeVisible();
    await expect(page.getByText(name, { exact: true })).toBeVisible();

    await createReadyItem(page);
    const shipping = page.getByText('Versand und Vorlage', { exact: true });
    await shipping.click();
    const select = page.getByLabel('Vorlage wählen');
    await expect(select.locator('option', { hasText: name })).toHaveCount(1);
    await select.selectOption({ label: `${name} · Alle Kategorien` });
    await page.getByRole('button', { name: 'Vorlage anwenden' }).click();
    await expect(page.getByText('Vorlage angewendet.')).toBeVisible();
    await expect(page.getByLabel('Abholhinweis')).toHaveValue('Abholung in Musterstadt, abends');
    await expect(page.getByLabel('Zahlungsart')).toHaveValue('Bar bei Abholung');
    await expect(page.getByLabel('Versandkosten €')).toHaveValue('4,99');

    // Gespeichert, nicht nur im Formular.
    await page.reload();
    await shipping.click();
    await expect(page.getByLabel('Abholhinweis')).toHaveValue('Abholung in Musterstadt, abends');

    // Ein eigener Wert bleibt stehen, wenn die Vorlage ohne „Alles ersetzen“ noch einmal kommt.
    await page.getByLabel('Zahlungsart').fill('Nur Überweisung');
    await page.getByRole('button', { name: 'Hinweise speichern' }).click();
    await expect(page.getByText('Hinweise gespeichert.')).toBeVisible();
    await page.getByRole('button', { name: 'Vorlage anwenden' }).click();
    await expect(page.getByText('Vorlage angewendet.').last()).toBeVisible();
    await expect(page.getByLabel('Zahlungsart')).toHaveValue('Nur Überweisung');

    await page.getByRole('button', { name: 'Alles ersetzen' }).click();
    await expect(page.getByText('Vorlage hat die Felder ersetzt.')).toBeVisible();
    await expect(page.getByLabel('Zahlungsart')).toHaveValue('Bar bei Abholung');
  });
});
