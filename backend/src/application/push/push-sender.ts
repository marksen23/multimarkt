import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as webpush from 'web-push';
import type { PushMessage } from '../../domain/push/notices';
import { vapidKeysFromSecret, type VapidKeys } from '../../domain/push/vapid-keys';

export type PushResult = 'delivered' | 'gone' | 'failed';

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

const TTL_SECONDS = 3 * 24 * 60 * 60;
const TIMEOUT_MS = 10_000;
// Kontakt für den Push-Dienst. Apple lehnt localhost-Adressen ab.
const VAPID_SUBJECT = 'https://github.com/marksen23/multimarkt';

/** Verschlüsselt und übergibt eine Mitteilung an den Push-Dienst des Browsers. */
@Injectable()
export class PushSender {
  private readonly logger = new Logger(PushSender.name);
  private keys: VapidKeys | null = null;

  constructor(private readonly config: ConfigService) {}

  publicKey(): string {
    return this.vapidKeys().publicKey;
  }

  async send(target: PushTarget, message: PushMessage): Promise<PushResult> {
    const { title, body, url, tag } = message;
    try {
      await webpush.sendNotification(
        { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
        JSON.stringify({ title, body, url, tag }),
        {
          vapidDetails: { subject: VAPID_SUBJECT, ...this.vapidKeys() },
          TTL: TTL_SECONDS,
          urgency: 'high',
          timeout: TIMEOUT_MS,
        },
      );
      return 'delivered';
    } catch (error) {
      const status = error instanceof webpush.WebPushError ? error.statusCode : null;
      if (status === 404 || status === 410) return 'gone';
      // Die Adresse ist geheim: wer sie kennt, kennt das Gerät. Nur der Host ins Log.
      const detail = error instanceof webpush.WebPushError ? `HTTP ${status} ${error.body}` : (error as Error).message;
      this.logger.error(`Mitteilung an ${new URL(target.endpoint).host} nicht zugestellt: ${detail.slice(0, 200)}`);
      return 'failed';
    }
  }

  private vapidKeys(): VapidKeys {
    if (this.keys) return this.keys;
    const secret = this.config.get<string>('JWT_SECRET')?.trim();
    if (!secret) throw new ServiceUnavailableException('Für Mitteilungen fehlt JWT_SECRET auf dem Server.');
    this.keys = vapidKeysFromSecret(secret);
    return this.keys;
  }
}
