import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { readEbayOfferSyncSettings } from '../../domain/ebay/offer-sync';
import { EBAY_OFFER_SYNC_QUEUE } from '../../infrastructure/queue/queue-names';

export const EBAY_OFFER_SYNC_JOB = 'tick';
export const EBAY_OFFER_SYNC_SCHEDULER_ID = 'ebay-offer-sync-recurring';
export const EBAY_OFFER_SYNC_JOB_KEY = 'ebay-offer-sync';

/**
 * Wiederkehrender Angebotsabgleich. Ein Neustart aktualisiert denselben
 * Scheduler. Ausgeschaltet bleibt der Knopf „Angebote jetzt abgleichen“.
 */
@Injectable()
export class EbayOfferSyncScheduler implements OnModuleInit {
  private readonly logger = new Logger(EbayOfferSyncScheduler.name);

  constructor(@InjectQueue(EBAY_OFFER_SYNC_QUEUE) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    const settings = readEbayOfferSyncSettings(process.env);
    const withTimeout = <T>(work: Promise<T>, ms: number): Promise<T> => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('redis unavailable')), ms);
      });
      return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
    };
    try {
      if (!settings.enabled) {
        await withTimeout(this.queue.removeJobScheduler(EBAY_OFFER_SYNC_SCHEDULER_ID), 5_000);
        return;
      }
      await withTimeout(
        this.queue.upsertJobScheduler(
          EBAY_OFFER_SYNC_SCHEDULER_ID,
          { every: settings.intervalMs },
          {
            name: EBAY_OFFER_SYNC_JOB,
            data: {},
            opts: { attempts: 2, backoff: { type: 'exponential', delay: 30_000 }, removeOnComplete: 20, removeOnFail: 20 },
          },
        ),
        5_000,
      );
    } catch (error) {
      this.logger.error(`eBay-Angebotsabgleich nicht geplant: ${(error as Error).message}`);
    }
  }
}
