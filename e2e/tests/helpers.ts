import { expect, type Locator, type Page } from '@playwright/test';
import path from 'node:path';

const TOKEN = process.env.APP_ACCESS_TOKEN ?? 'e2e-not-a-secret';
const FIXTURE = path.join(__dirname, '..', 'fixtures', 'item.jpg');

/** Titel aus der Stub-Analyse. */
export const TITLE = 'E2E Testjacke blau';

export async function signIn(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Resale OS' })).toBeVisible();
  await page.getByLabel('Access Token').fill(TOKEN);
  await page.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
}

/** Erfasst einen Artikel, bestätigt die Stub-Analyse und wartet auf „Bereit“. */
export async function createReadyItem(page: Page): Promise<void> {
  await page.goto('/new');
  await expect(page.getByRole('heading', { name: 'Neuer Artikel' })).toBeVisible();

  const gallery = page.locator('input[type="file"][multiple]');
  await gallery.setInputFiles(FIXTURE);
  await expect(page.getByText('Titelbild')).toBeVisible();
  await page.getByRole('button', { name: 'Analysieren' }).click();

  await expect(page.getByText('Wie ist der Zustand?')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByLabel('Titel')).toHaveValue(TITLE);
  await expect(page.getByText('KI-Vorschlag:')).toBeVisible();

  const confirmButtons = page.getByRole('button', { name: 'Stimmt' });
  for (let i = 0; i < 12; i += 1) {
    if ((await confirmButtons.count()) === 0) break;
    await confirmButtons.first().click();
    await page.waitForTimeout(200);
  }
  await expect(confirmButtons).toHaveCount(0);

  await page.getByRole('tab', { name: 'Gut' }).click();
  await page.getByRole('button', { name: /Zustand bestätigen|Bereit stellen/ }).click();
  await expect(page.getByText('Bereit', { exact: true })).toBeVisible({ timeout: 20_000 });
}

/** Karte eines Portals unter „Texte zum Kopieren“. */
export function portalCard(page: Page, portal: string): Locator {
  return page
    .getByRole('link', { name: 'Portal öffnen' })
    .locator('xpath=../..')
    .filter({ has: page.getByText(portal, { exact: true }) });
}

/** Klappt die Karte eines Portals auf. Es ist immer höchstens eine offen. */
export async function openPortal(page: Page, portal: string): Promise<Locator> {
  const card = portalCard(page, portal);
  const toggle = card.locator('button[aria-expanded]').first();
  await expect(toggle).toBeVisible({ timeout: 30_000 });
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  return card;
}
