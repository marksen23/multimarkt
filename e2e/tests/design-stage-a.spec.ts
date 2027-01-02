import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { TITLE, createReadyItem, signIn } from './helpers';

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'item.jpg');

/** Antwortet wie ein Proxy vor der neu startenden App: 502 mit HTML statt JSON. */
async function breakApi(page: Page, pathPattern: string): Promise<() => Promise<void>> {
  const origin = new URL(page.url()).origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${origin}/api/${pathPattern}$`);
  await page.route(pattern, (route) =>
    route.fulfill({ status: 502, contentType: 'text/html', body: '<html><body>Bad Gateway</body></html>' }),
  );
  return () => page.unroute(pattern);
}

test.describe('Design, Etappe A: Handy', () => {
  test.use({ viewport: { width: 390, height: 560 } });

  test('Anmeldetext, Hauptknopf, Fehlertexte, Filter und Position', async ({ page }) => {
    // 29: Die Anmeldung nennt Coolify, nicht Render.
    await page.goto('/');
    await expect(page.getByText('Coolify')).toBeVisible();
    await expect(page.getByText('Render')).toHaveCount(0);
    await signIn(page);

    // 24: Der Kamera-Knopf ragt über die Navigation. Der Hauptknopf darüber
    // muss auf seiner ganzen Fläche selbst den Tipp bekommen.
    await page.goto('/new');
    await page.locator('input[type="file"][multiple]').setInputFiles(FIXTURE);
    const main = page.getByRole('button', { name: 'Analysieren' });
    await expect(main).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    const covered = await main.evaluate((button) => {
      const box = button.getBoundingClientRect();
      const nav = document.querySelector('nav.fixed')!.getBoundingClientRect();
      const misses: string[] = [];
      // Ohne die runden Ecken: dort liegt schon die Leiste dahinter.
      for (let x = box.left + 20; x < box.right - 20; x += 6) {
        for (const y of [box.top + 2, box.bottom - 6, box.bottom - 1.5]) {
          const hit = document.elementFromPoint(x, y);
          if (!hit || !button.contains(hit)) misses.push(`${Math.round(x)}/${Math.round(y)}`);
        }
      }
      return { misses, gapToNav: Math.round(nav.top - box.bottom) };
    });
    // Die Leiste klebt wirklich über der Navigation, sonst prüft der Test nichts.
    expect(covered.gapToNav).toBeLessThan(40);
    expect(covered.misses).toEqual([]);

    await createReadyItem(page);
    const itemPath = new URL(page.url()).pathname;
    // 30: Jede Seite hat ihren eigenen Titel.
    await expect(page).toHaveTitle(`${TITLE} · Resale OS`);

    // 25: Hakt der Server, steht das da. Auf Deutsch, mit einem Weg weiter.
    let repair = await breakApi(page, 'items/[^/?]+');
    await page.reload();
    await expect(page.getByText('Der Artikel lädt gerade nicht')).toBeVisible();
    await expect(page.getByText('Der Server hat gerade ein Problem. Versuch es gleich noch einmal.')).toBeVisible();
    await expect(page.getByText('Artikel nicht gefunden')).toHaveCount(0);
    await expect(page.getByText('Bad Gateway')).toHaveCount(0);
    await repair();
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await expect(page.getByRole('heading', { name: TITLE })).toBeVisible();

    await page.goto('/items/00000000-0000-4000-8000-000000000000');
    await expect(page.getByText('Artikel nicht gefunden')).toBeVisible();
    await expect(page.getByText('Diesen Artikel gibt es nicht oder nicht mehr.')).toBeVisible();

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Heute', exact: true, level: 1 })).toBeVisible();
    repair = await breakApi(page, 'items');
    await page.reload();
    await expect(page.getByText('Der Server hat gerade ein Problem. Versuch es gleich noch einmal.')).toBeVisible();
    await expect(page.getByText('Lädt…')).toHaveCount(0);
    await repair();
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await expect(page.getByText('Der Server hat gerade ein Problem.')).toHaveCount(0);

    // 26: Filter und Suche stehen nach „Zurück“ noch da, ein neuer Aufruf beginnt frisch.
    const tabs = page.getByRole('navigation', { name: 'Hauptnavigation' });
    await tabs.getByRole('link', { name: 'Bestand' }).click();
    await expect(page).toHaveTitle('Bestand · Resale OS');
    const ready = page.getByRole('tab', { name: /^Inserieren/ });
    await ready.click();
    await page.getByRole('searchbox').fill('Testjacke');
    await page.locator(`a[href="${itemPath}"]`).click();
    await expect(page.getByRole('heading', { name: TITLE })).toBeVisible();
    await page.goBack();
    await expect(ready).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('searchbox')).toHaveValue('Testjacke');
    await tabs.getByRole('link', { name: 'Mehr' }).click();
    await tabs.getByRole('link', { name: 'Bestand' }).click();
    await expect(page.getByRole('tab', { name: /^Aktiv/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('searchbox')).toHaveValue('');

    // 26: Neue Seiten beginnen oben, „Zurück“ landet an der alten Stelle.
    await tabs.getByRole('link', { name: 'Mehr' }).click();
    await expect(page.getByRole('heading', { name: 'Mehr', exact: true, level: 1 })).toBeVisible();
    const backup = page.getByRole('link', { name: /^Sicherung/ });
    await backup.scrollIntoViewIfNeeded();
    const position = await page.evaluate(() => window.scrollY);
    expect(position).toBeGreaterThan(100);
    await backup.click();
    await expect(page.getByRole('heading', { name: 'Sicherung und Monatsauswertung', level: 1 })).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Mehr', exact: true, level: 1 })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(position);
  });
});

test.describe('Design, Etappe A: Desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('Menü, Dialoge mit der Tastatur, schmaler Bestand-Kopf', async ({ page }) => {
    await signIn(page);

    // 28: Mitteilungen und Etiketten stehen im Menü.
    const menu = page.locator('aside');
    await menu.getByRole('link', { name: 'Mitteilungen' }).click();
    await expect(page.getByRole('heading', { name: 'Mitteilungen', exact: true, level: 1 })).toBeVisible();
    await expect(page).toHaveTitle('Mitteilungen · Resale OS');
    await menu.getByRole('link', { name: 'Etiketten' }).click();
    await expect(page.getByRole('heading', { name: 'Etiketten', exact: true, level: 1 })).toBeVisible();

    await createReadyItem(page);

    // 27: Tab bleibt im Dialog, Escape gibt den Fokus an den Auslöser zurück.
    const more = page.getByRole('button', { name: 'Weitere Aktionen' });
    await more.click();
    await page.getByRole('menuitem', { name: 'Als verkauft markieren' }).click();
    const dialog = page.getByRole('dialog', { name: 'Verkauft' });
    await expect(dialog).toBeVisible();
    const inDialog = () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
    expect(await inDialog()).toBe(true);
    const seen = new Set<string>();
    for (let i = 0; i < 30; i += 1) {
      await page.keyboard.press('Tab');
      expect(await inDialog()).toBe(true);
      seen.add(await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120) ?? ''));
    }
    // Der Fokus wandert wirklich durch mehrere Felder und hängt nicht fest.
    expect(seen.size).toBeGreaterThan(2);
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press('Shift+Tab');
      expect(await inDialog()).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(more).toBeFocused();

    // 30: Mit verkauftem Artikel zeigt der Bestand „Verkaufsliste“. Auf 320 px
    // darf der Knopf die Überschrift nicht überdecken.
    await more.click();
    await page.getByRole('menuitem', { name: 'Als verkauft markieren' }).click();
    await page.getByLabel('Verkaufspreis €').fill('25,00');
    await page.getByRole('button', { name: 'Verkauf speichern' }).click();
    await expect(page.getByText('25,00 €').first()).toBeVisible({ timeout: 15_000 });

    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/bestand');
    const heading = page.getByRole('heading', { name: 'Bestand', exact: true, level: 1 });
    const csv = page.getByRole('button', { name: 'Verkaufte Artikel als CSV herunterladen' });
    await expect(csv).toBeVisible();
    const headingBox = await heading.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect().right;
    });
    const csvBox = (await csv.boundingBox())!;
    expect(headingBox).toBeLessThanOrEqual(csvBox.x);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
});
