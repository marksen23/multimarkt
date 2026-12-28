import { createECDH } from 'node:crypto';
import { alertNotices, saleNotice } from './notices';
import { arePushKeys, isPushServiceEndpoint } from './push-endpoint';
import { vapidKeysFromSecret } from './vapid-keys';

describe('isPushServiceEndpoint', () => {
  it.each([
    'https://web.push.apple.com/QGuQyavXutnMH',
    'https://fcm.googleapis.com/fcm/send/abc:def',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://db5p.notify.windows.com/w/?token=abc',
  ])('nimmt %s', (endpoint) => expect(isPushServiceEndpoint(endpoint)).toBe(true));

  it.each([
    'http://web.push.apple.com/abc',
    'https://localhost/abc',
    'https://10.0.0.5/abc',
    'https://push.apple.com.example.org/abc',
    'https://evilpush.apple.com.example.org/',
    'https://fcm.googleapis.com:8443/abc',
    'https://user:pw@fcm.googleapis.com/abc',
    'kein link',
  ])('lehnt %s ab', (endpoint) => expect(isPushServiceEndpoint(endpoint)).toBe(false));
});

describe('arePushKeys', () => {
  const p256dh = Buffer.alloc(65, 4).toString('base64url');
  const auth = Buffer.alloc(16, 1).toString('base64url');
  it('prüft Länge und Zeichen', () => {
    expect(arePushKeys({ p256dh, auth })).toBe(true);
    expect(arePushKeys({ p256dh, auth: 'kurz' })).toBe(false);
    expect(arePushKeys({ p256dh: `${p256dh}!`, auth })).toBe(false);
  });
});

describe('vapidKeysFromSecret', () => {
  it('liefert zum selben Geheimnis dasselbe gültige Paar', () => {
    const keys = vapidKeysFromSecret('geheim');
    expect(vapidKeysFromSecret('geheim')).toEqual(keys);
    expect(vapidKeysFromSecret('anders').publicKey).not.toBe(keys.publicKey);
    const ecdh = createECDH('prime256v1');
    ecdh.setPrivateKey(keys.privateKey, 'base64url');
    expect(ecdh.getPublicKey('base64url')).toBe(keys.publicKey);
    expect(Buffer.from(keys.publicKey, 'base64url')).toHaveLength(65);
  });
});

describe('Mitteilungstexte', () => {
  it('meldet nur Sicherung und eBay-Verbindung', () => {
    const notices = alertNotices(['job.backup.failed', 'job.price-markdown.failed', 'ebay.disconnected', 'toString']);
    expect(notices.map((notice) => notice.keys)).toEqual([['alert:job.backup.failed']]);
    expect(notices[0].url).toBe('/einrichtung');
  });

  it('nennt einen einzelnen Verkauf mit Preis', () => {
    const notice = saleNotice([{ id: 'a', title: 'Lampe', salePriceEur: 25, matched: true }]);
    expect(notice).toMatchObject({ title: 'Verkauf auf eBay erkannt', body: 'Lampe für 25,00 €. In der App bestätigen.', keys: ['sale:a'] });
  });

  it('sagt, wenn kein Artikel passt', () => {
    expect(saleNotice([{ id: 'a', title: null, salePriceEur: 3.5, matched: false }])?.body).toBe(
      'Artikel ohne Titel für 3,50 €. Dazu gibt es keinen passenden Artikel.',
    );
  });

  it('fasst mehrere Verkäufe zusammen', () => {
    const sales = ['A', 'B', 'C', 'D'].map((title) => ({ id: title, title, salePriceEur: 1, matched: true }));
    const notice = saleNotice(sales);
    expect(notice).toMatchObject({ title: '4 Verkäufe auf eBay erkannt', body: 'A, B, C und 1 weitere. In der App bestätigen.' });
    expect(notice?.keys).toHaveLength(4);
    expect(saleNotice([])).toBeNull();
  });
});
