import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

// Die Headless Shell meldet Mitteilungen immer als gesperrt, das volle Chromium nicht.
test.use({ channel: 'chromium' });

/**
 * Der Push-Dienst des Browsers ist hier ersetzt: Er braucht das Internet.
 * Anmeldung beim eigenen Server und Service Worker laufen echt.
 */
test.describe('Mitteilungen', () => {
  test('Gerät einschalten, testen und ausschalten', async ({ page, context }) => {
    await context.grantPermissions(['notifications']);
    await context.addInitScript(() => {
      const store = 'e2e_push_key';
      const base64url = (bytes: Uint8Array) =>
        btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const make = (key: number[]) => {
        const endpoint = 'https://fcm.googleapis.com/fcm/send/e2e-device';
        const keys = { p256dh: base64url(new Uint8Array(65).fill(4)), auth: base64url(new Uint8Array(16).fill(1)) };
        return {
          endpoint,
          options: { applicationServerKey: new Uint8Array(key).buffer },
          toJSON: () => ({ endpoint, expirationTime: null, keys }),
          unsubscribe: async () => {
            localStorage.removeItem(store);
            return true;
          },
        } as unknown as PushSubscription;
      };
      PushManager.prototype.getSubscription = async () => {
        const saved = localStorage.getItem(store);
        return saved ? make(JSON.parse(saved)) : null;
      };
      PushManager.prototype.subscribe = async (options) => {
        const key = [...(options?.applicationServerKey as Uint8Array)];
        localStorage.setItem(store, JSON.stringify(key));
        return make(key);
      };
    });
    await page.route('**/api/push/test', (route) => route.fulfill({ json: { data: { result: 'delivered' } } }));

    await signIn(page);
    await page.goto('/mehr');
    await page.getByRole('navigation', { name: 'Mehr' }).getByRole('link', { name: /Mitteilungen/ }).click();
    const saved = page.waitForResponse((response) => response.url().endsWith('/api/push/subscriptions'));
    await page.getByRole('button', { name: 'Einschalten' }).click();
    expect((await saved).status()).toBe(200);
    await expect(page.getByText('Auf diesem Gerät eingeschaltet')).toBeVisible();

    await page.reload();
    await page.getByRole('button', { name: 'Testmitteilung senden' }).click();
    await expect(page.getByText('Unterwegs. Sie sollte gleich erscheinen.')).toBeVisible();

    const removed = page.waitForResponse((response) => response.url().endsWith('/api/push/subscriptions/remove'));
    await page.getByRole('button', { name: 'Ausschalten' }).click();
    expect((await removed).status()).toBe(200);
    await expect(page.getByRole('button', { name: 'Einschalten' })).toBeVisible();
  });

  test('Service Worker zeigt eine eingehende Nachricht an', async ({ page, context, baseURL }) => {
    await context.grantPermissions(['notifications'], { origin: baseURL });
    const client = await context.newCDPSession(page);
    const registration = new Promise<string>((resolve) => {
      client.on('ServiceWorker.workerVersionUpdated', ({ versions }) => {
        const active = versions.find((version) => version.status === 'activated');
        if (active) resolve(active.registrationId);
      });
    });
    await client.send('ServiceWorker.enable');
    await signIn(page);
    await page.evaluate(async () => void (await navigator.serviceWorker.ready));

    // Mitlesen statt getNotifications(): Das räumt in Chrome Mitteilungen weg,
    // die beim Abfragen noch nicht ganz angezeigt sind.
    const [worker] = context.serviceWorkers();
    await worker.evaluate(() => {
      const scope = self as unknown as { registration: ServiceWorkerRegistration; shown: unknown[] };
      const show = scope.registration.showNotification.bind(scope.registration);
      scope.shown = [];
      scope.registration.showNotification = async (title, options) => {
        await show(title, options);
        scope.shown.push({ title, body: options?.body, url: options?.data.url });
      };
    });
    const shown = () => worker.evaluate(() => (self as unknown as { shown: { title: string }[] }).shown);
    const deliver = async (data: string) =>
      client.send('ServiceWorker.deliverPushMessage', { origin: new URL(baseURL!).origin, registrationId: await registration, data });

    await deliver(JSON.stringify({ title: 'Verkauf auf eBay erkannt', body: 'Lampe für 25,00 €.', url: '/', tag: 'sale:1' }));
    await expect.poll(shown).toEqual([{ title: 'Verkauf auf eBay erkannt', body: 'Lampe für 25,00 €.', url: '/' }]);

    // Unlesbarer Inhalt darf nicht still bleiben, sonst entzieht Safari die Erlaubnis.
    await deliver('kaputt');
    await expect.poll(async () => (await shown()).map((notice) => notice.title)).toContain('Resale OS');
  });
});
