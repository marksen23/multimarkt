/**
 * Push-Dienste der Browser. Der Server schickt nur dorthin, damit eine
 * eingetragene Adresse ihn nicht ins eigene Netz rufen lässt.
 */
const EXACT_HOSTS = ['fcm.googleapis.com'];
const HOST_SUFFIXES = ['.push.apple.com', '.push.services.mozilla.com', '.notify.windows.com'];

export function isPushServiceEndpoint(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.port !== '' || url.username !== '' || url.password !== '') return false;
  return EXACT_HOSTS.includes(url.hostname) || HOST_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix));
}

/** Öffentlicher P-256-Punkt (65 Byte) und Geheimnis (16 Byte), wie der Browser sie liefert. */
export function arePushKeys(keys: { p256dh: string; auth: string }): boolean {
  return byteLength(keys.p256dh) === 65 && byteLength(keys.auth) === 16;
}

function byteLength(value: string): number {
  return /^[A-Za-z0-9_-]+$/.test(value) ? Buffer.from(value, 'base64url').length : 0;
}
