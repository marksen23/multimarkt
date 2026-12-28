// Wird vom erzeugten Service Worker geladen (vite.config.ts, importScripts).
// Safari entzieht die Erlaubnis, wenn eine Push-Nachricht keine Mitteilung
// zeigt. Deshalb erscheint auch bei unlesbarem Inhalt eine.
self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    // Der Ersatztext unten reicht.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'Resale OS', {
      body: message.body || 'In der App gibt es etwas Neues.',
      tag: message.tag,
      icon: '/icon-192.png',
      lang: 'de',
      data: { url: message.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin);
  const url = target.origin === self.location.origin ? target.href : self.location.origin;
  event.waitUntil(openApp(url));
});

async function openApp(url) {
  const [tab] = await self.clients.matchAll({ type: 'window' });
  if (tab) {
    try {
      await tab.focus();
      if (tab.url !== url) await tab.navigate(url);
      return;
    } catch {
      // Dann eben ein neues Fenster.
    }
  }
  await self.clients.openWindow(url);
}
