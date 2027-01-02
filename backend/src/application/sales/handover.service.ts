import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import {
  groupHandovers,
  HandoverEntry,
  HandoverRow,
  SettableHandoverStatus,
} from '../../domain/sales/handover';
import { ItemEntity } from '../../infrastructure/database/entities';

export interface HandoverUpdate {
  status: SettableHandoverStatus;
  /** Fehlt das Feld, bleibt die gespeicherte Nummer stehen. */
  trackingNumber?: string | null;
}

export interface HandoverResult {
  itemIds: string[];
}

/** Was nach dem Verkauf noch zu verschicken oder zu übergeben ist. Kein Portal wird angesprochen. */
@Injectable()
export class HandoverService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Offene Sendungen, die älteste zuerst. Voll erstattete Verkäufe fallen heraus. */
  async open(userId: string): Promise<HandoverEntry[]> {
    const rows: HandoverRow[] = await this.dataSource.manager.query(
      `
      SELECT i.id,
             i.title,
             i.storage_location AS "storageLocation",
             i.private_note AS "privateNote",
             i.sale_buyer AS "buyer",
             i.sale_portal AS "portal",
             (i.pickup_only OR i.logistics_bulky) AS "pickup",
             to_char(
               COALESCE(i.sale_date, (i.sold_at AT TIME ZONE 'Europe/Berlin')::date),
               'YYYY-MM-DD'
             ) AS "soldOn",
             sold_bundle.id AS "bundleId",
             sold_bundle.title AS "bundleTitle"
      FROM items i
      LEFT JOIN (
        SELECT bi.item_id, b.id, b.title
        FROM bundle_items bi
        INNER JOIN bundles b ON b.id = bi.bundle_id AND b.status = 'SOLD'
      ) sold_bundle ON sold_bundle.item_id = i.id
      WHERE i.user_id = $1
        AND i.status = 'SOLD'
        AND i.handover_status = 'open'
        AND NOT EXISTS (
          SELECT 1
          FROM item_sales s
          INNER JOIN sale_refunds r ON r.sale_id = s.id AND r.kind = 'full'
          WHERE s.item_id = i.id AND s.restocked = FALSE
        )
      ORDER BY "soldOn" ASC NULLS LAST, i.created_at ASC, i.id ASC
      `,
      [userId],
    );
    return groupHandovers(rows);
  }

  /** Ein verkauftes Bundle ist eine Sendung: Die Änderung gilt für alle seine Artikel. */
  async update(
    userId: string,
    itemId: string,
    update: HandoverUpdate,
    now: Date = new Date(),
  ): Promise<HandoverResult> {
    return this.dataSource.transaction(async (manager) => {
      const siblings: Array<{ id: string }> = await manager.query(
        `
        SELECT other.item_id AS id
        FROM bundle_items mine
        INNER JOIN bundles b ON b.id = mine.bundle_id AND b.status = 'SOLD'
        INNER JOIN bundle_items other ON other.bundle_id = b.id
        WHERE mine.item_id = $1
        `,
        [itemId],
      );
      const ids = [...new Set([itemId, ...siblings.map((row) => row.id)])];
      const items = await manager.find(ItemEntity, {
        where: { id: In(ids), userId },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      const target = items.find((item) => item.id === itemId);
      if (!target) throw new NotFoundException('Den Artikel gibt es nicht mehr.');
      if (target.status !== 'SOLD') {
        throw new BadRequestException('Verschicken oder übergeben lässt sich nur ein verkaufter Artikel.');
      }

      const sold = items.filter((item) => item.status === 'SOLD');
      for (const item of sold) {
        if (item.handoverStatus !== update.status) {
          item.handoverStatus = update.status;
          item.handedOverAt = update.status === 'open' ? null : now;
        }
        if (update.status !== 'shipped') item.trackingNumber = null;
        else if (update.trackingNumber !== undefined) {
          item.trackingNumber = update.trackingNumber?.trim() || null;
        }
      }
      await manager.save(sold);
      return { itemIds: sold.map((item) => item.id) };
    });
  }
}
