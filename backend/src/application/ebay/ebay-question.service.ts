import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { NewQuestion } from '../../domain/push/notices';
import { EbayMessageClient } from '../../marketplaces/ebay/ebay-message.client';
import { EbaySetupService } from './ebay-setup.service';

/** Neue Käuferfragen für die Mitteilungen. Gespeichert wird davon nichts. */
@Injectable()
export class EbayQuestionService {
  private readonly logger = new Logger(EbayQuestionService.name);

  constructor(
    private readonly ebay: EbaySetupService,
    private readonly messages: EbayMessageClient,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  /** Ein Fehler bei eBay darf Verkäufe und Störungen nicht aufhalten: Er wird notiert, der nächste Lauf fragt wieder. */
  async unreadSince(userId: string, since: Date): Promise<NewQuestion[]> {
    try {
      const access = await this.ebay.prepareMessageAccess();
      if (!access) return [];
      const fresh = (await this.messages.listUnread(access)).filter((message) => message.sentAt >= since);
      return await Promise.all(
        fresh.map(async (message) => ({
          id: message.messageId,
          text: message.text,
          item: message.listingId ? await this.itemFor(userId, message.listingId) : null,
        })),
      );
    } catch (error) {
      this.logger.warn(`Käuferfragen nicht gelesen: ${error instanceof Error ? error.message : 'Fehler'}`);
      return [];
    }
  }

  private async itemFor(userId: string, listingId: string): Promise<{ id: string; title: string | null } | null> {
    const rows: Array<{ id: string; title: string | null }> = await this.dataSource.query(
      `
      SELECT i.id, i.title
      FROM marketplace_projections p
      INNER JOIN canonical_listings l ON l.id = p.canonical_listing_id
      INNER JOIN items i ON i.id = l.item_id
      WHERE p.marketplace_id = 'EBAY'
        AND l.user_id = $1
        AND (p.external_platform_id = $2 OR p.publish_meta->>'listingId' = $2)
      ORDER BY p.created_at DESC
      LIMIT 1
      `,
      [userId, listingId],
    );
    return rows[0] ?? null;
  }
}
