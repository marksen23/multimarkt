import { createECDH, hkdfSync } from 'node:crypto';

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

/**
 * Schlüsselpaar, mit dem sich der Server beim Push-Dienst ausweist.
 * Es wird aus JWT_SECRET abgeleitet: gleiches Geheimnis, gleiches Paar.
 * So braucht es keine weitere Variable und keinen Schlüssel in der
 * Datenbank. Wechselt JWT_SECRET, muss jedes Gerät neu einschalten.
 */
export function vapidKeysFromSecret(secret: string): VapidKeys {
  for (let round = 0; ; round += 1) {
    const candidate = Buffer.from(hkdfSync('sha256', secret, '', `resaleos.vapid.v1:${round}`, 32));
    const ecdh = createECDH('prime256v1');
    try {
      ecdh.setPrivateKey(candidate);
    } catch {
      continue; // Liegt praktisch nie außerhalb der Kurvenordnung.
    }
    return { publicKey: ecdh.getPublicKey('base64url'), privateKey: candidate.toString('base64url') };
  }
}
