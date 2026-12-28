import { pushApi, type PushResult } from '../api/push';
import { isIos, keyBytes, pushSupport, sameKey, type PushSupport } from './push-support';

export function currentPushSupport(): PushSupport {
  return pushSupport({
    secure: window.isSecureContext,
    hasPush: 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
    ios: isIos(navigator.userAgent, navigator.maxTouchPoints),
    installed: window.matchMedia('(display-mode: standalone)').matches,
  });
}

/**
 * Ist dieses Gerät angemeldet? Meldet es dabei beim Server nach, falls der
 * es nicht mehr kennt, etwa nach dem Einspielen einer Sicherung.
 */
export async function resumePush(publicKey: string): Promise<boolean> {
  if (Notification.permission !== 'granted') return false;
  const subscription = await currentSubscription();
  if (!subscription || !sameKey(subscription.options.applicationServerKey, publicKey)) return false;
  await pushApi.subscribe(subscription.toJSON());
  return true;
}

/** Muss direkt aus einem Tippen heraus laufen, sonst fragt Safari nicht nach. */
export async function enablePush(publicKey: string): Promise<'enabled' | 'denied'> {
  if ((await Notification.requestPermission()) !== 'granted') return 'denied';
  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  // Mit einem alten Serverschlüssel nimmt der Push-Dienst nichts mehr an.
  if (existing && !sameKey(existing.options.applicationServerKey, publicKey)) await existing.unsubscribe();
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(publicKey),
  });
  await pushApi.subscribe(subscription.toJSON());
  return 'enabled';
}

export async function disablePush(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  // Erst das Gerät: Ist der Server nicht da, meldet der Push-Dienst es ihm später.
  await subscription.unsubscribe();
  await pushApi.unsubscribe(subscription.endpoint).catch(() => undefined);
}

export async function testPush(): Promise<PushResult> {
  const subscription = await currentSubscription();
  if (!subscription) return 'gone';
  return (await pushApi.test(subscription.endpoint)).result;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (currentPushSupport() !== 'ready') return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}
