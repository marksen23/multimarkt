import { expect, test, type Page } from '@playwright/test';
import { createReadyItem, signIn } from './helpers';

const PAGES = [
  '/',
  '/bestand',
  '/mehr',
  '/new',
  '/ankauf',
  '/verkaeufe',
  '/einrichtung',
  '/vorlagen',
  '/sicherung',
  '/bundles',
  '/wiedervorlage',
  '/etiketten',
  '/mitteilungen',
  '/account',
];

/**
 * Misst jedes sichtbare Bedienelement: entweder ist die Fläche selbst 44 × 44 px
 * groß, oder ein Tipp 21 px neben der Mitte trifft trotzdem das Element
 * (.tw-tap). Links mitten in einem Satz sind ausgenommen.
 */
async function measure(page: Page) {
  return page.evaluate(() => {
    const small: string[] = [];
    let checked = 0;
    const name = (el: Element) =>
      `${el.tagName} „${(el.getAttribute('aria-label') ?? (el as HTMLElement).innerText ?? '').replace(/\s+/g, ' ').slice(0, 40)}“`;
    for (const el of document.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, summary')) {
      if (!el.checkVisibility() || el.closest('[inert]')) continue;
      const type = (el as HTMLInputElement).type;
      const label = ['checkbox', 'radio', 'file'].includes(type) ? el.closest('label') : null;
      const target = label ?? el;
      if (target.getBoundingClientRect().width < 3) continue;
      const inSentence =
        el.tagName === 'A' &&
        getComputedStyle(el).display === 'inline' &&
        [...el.parentElement!.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim().length > 2);
      if (inSentence) continue;
      checked += 1;
      target.scrollIntoView({ block: 'center', inline: 'center' });
      const box = target.getBoundingClientRect();
      if (box.width >= 43.5 && box.height >= 43.5) continue;
      if ((el as HTMLButtonElement).disabled) {
        small.push(`${name(el)} ${Math.round(box.width)}×${Math.round(box.height)} (gesperrt)`);
        continue;
      }
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      const hits = (px: number, py: number) => {
        const hit = document.elementFromPoint(px, py);
        return hit !== null && target.contains(hit);
      };
      if (!hits(x, y - 21) || !hits(x, y + 21) || !hits(x - 21, y) || !hits(x + 21, y)) {
        small.push(`${name(el)} ${Math.round(box.width)}×${Math.round(box.height)}`);
      }
    }
    // Grün gefüllt ist nur der Hauptknopf der Ansicht. Die Kamera in der Leiste gehört nicht dazu.
    const probe = document.createElement('span');
    probe.className = 'bg-accent';
    document.body.append(probe);
    const accent = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const primary = [...document.querySelectorAll<HTMLElement>('main button, main a[href]')]
      .filter((el) => el.checkVisibility() && getComputedStyle(el).backgroundColor === accent)
      .map(name);
    return { small, checked, primary };
  });
}

test.describe('Design, Etappe C: Bedienung am Handy', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('Jedes Bedienelement ist auf 44 px antippbar, höchstens ein grüner Hauptknopf je Seite', async ({ page }) => {
    await signIn(page);
    await createReadyItem(page);
    const ready = new URL(page.url()).pathname;
    const problems: string[] = [];
    for (const path of [ready, ...PAGES]) {
      await page.goto(path);
      await expect(page.locator('main h1').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      const { small, checked, primary } = await measure(page);
      // Mindestens die Navigation, sonst hat der Test nichts gesehen.
      expect(checked, path).toBeGreaterThan(4);
      problems.push(...small.map((entry) => `${path}: ${entry}`));
      if (primary.length > 1) problems.push(`${path}: ${primary.length} grüne Knöpfe: ${primary.join(', ')}`);
    }
    expect(problems).toEqual([]);
  });

  test('Der Hinweis über den Seiten ist eine Zeile, technische Details sind zugeklappt', async ({ page }) => {
    await signIn(page);
    await page.goto('/bestand');
    const line = page.locator('a[href="/einrichtung"]:visible');
    await expect(line).toHaveCount(1);
    expect((await line.boundingBox())!.height).toBeLessThanOrEqual(45);
    await line.click();
    await expect(page).toHaveURL(/\/einrichtung$/);
    await expect(page.getByText('EBAY_CLIENT_ID', { exact: true })).toBeHidden();
    await page.getByText('Technische Details').last().click();
    await expect(page.getByText('EBAY_CLIENT_ID', { exact: true })).toBeVisible();
  });
});
