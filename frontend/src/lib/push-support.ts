export type PushSupport = 'ready' | 'insecure' | 'install' | 'unsupported';

export interface PushEnvironment {
  secure: boolean;
  hasPush: boolean;
  /** iPhone oder iPad */
  ios: boolean;
  /** vom Home-Bildschirm gestartet */
  installed: boolean;
}

/** iPhones liefern Push nur an Apps auf dem Home-Bildschirm, ab iOS 16.4. */
export function pushSupport(env: PushEnvironment): PushSupport {
  if (!env.secure) return 'insecure';
  if (env.ios && !env.installed) return 'install';
  return env.hasPush ? 'ready' : 'unsupported';
}

/** iPads geben sich als Mac aus, haben aber einen Touchscreen. */
export function isIos(userAgent: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

export function sameKey(current: ArrayBuffer | null | undefined, publicKey: string): boolean {
  if (!current) return false;
  const expected = keyBytes(publicKey);
  const actual = new Uint8Array(current);
  return actual.length === expected.length && actual.every((byte, index) => byte === expected[index]);
}

export function keyBytes(publicKey: string): Uint8Array<ArrayBuffer> {
  const raw = atob(publicKey.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}
