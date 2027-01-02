import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { ebayTrackingNumber, type EbayCarrier } from '../../domain/ebay/shipment';
import { DetectedEbaySaleEntity, ItemEntity } from '../../infrastructure/database/entities';
import { EbayFulfillmentClient } from '../../marketplaces/ebay/ebay-fulfillment.client';
import { EbaySetupService } from '../ebay/ebay-setup.service';

export interface EbayShipmentView {
  ebayOrderId: string;
  reportedAt: string | null;
  trackingNumber: string | null;
  carrier: string | null;
}

/** Meldet die Sendungsnummer eines bestätigten eBay-Verkaufs an eBay. Nur auf Knopfdruck. */
@Injectable()
export class EbayShipmentService {
  constructor(
    private readonly ebay: EbaySetupService,
    private readonly fulfillment: EbayFulfillmentClient,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  /** Null, wenn zum laufenden Verkauf keine eBay-Bestellung bekannt ist. */
  async forItem(userId: string, itemId: string): Promise<EbayShipmentView | null> {
    const id = await this.saleId(this.dataSource.manager, userId, itemId);
    if (!id) return null;
    return toView(await this.dataSource.manager.findOneByOrFail(DetectedEbaySaleEntity, { id }));
  }

  async report(userId: string, itemId: string, carrier: EbayCarrier): Promise<EbayShipmentView> {
    const item = await this.dataSource.manager.findOneBy(ItemEntity, { id: itemId, userId });
    if (!item) throw new NotFoundException('Den Artikel gibt es nicht mehr.');
    if (item.status !== 'SOLD' || item.handoverStatus !== 'shipped') {
      throw new BadRequestException('Zuerst den Artikel als verschickt markieren.');
    }
    const trackingNumber = ebayTrackingNumber(item.trackingNumber);
    if (!trackingNumber) {
      throw new BadRequestException('eBay braucht eine Sendungsnummer aus Buchstaben und Ziffern.');
    }

    // Die Sperre hält einen zweiten Tipp auf, bis klar ist, ob der erste ankam.
    return this.dataSource.transaction(async (manager) => {
      const id = await this.saleId(manager, userId, itemId);
      if (!id) throw new BadRequestException('Zu diesem Verkauf ist keine eBay-Bestellung bekannt.');
      const sale = await manager.findOneOrFail(DetectedEbaySaleEntity, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (sale.shipmentReportedAt) return toView(sale);

      const access = await this.ebay.prepareShippingAccess();
      const order = { ...access, orderId: sale.ebayOrderId };
      // Ein abgebrochener Versuch oder ein Eintrag direkt bei eBay darf nicht doppelt gemeldet werden.
      const known = (await this.fulfillment.listShipments(order)).find((shipment) =>
        shipment.lineItemIds.includes(sale.ebayLineItemId),
      );
      if (!known) {
        await this.fulfillment.createShipment({
          ...order,
          lineItemId: sale.ebayLineItemId,
          carrier,
          trackingNumber,
          shippedAt: item.handedOverAt && item.handedOverAt > sale.soldAt ? item.handedOverAt : null,
        });
      }
      sale.shipmentReportedAt = new Date();
      sale.shipmentTrackingNumber = known ? known.trackingNumber : trackingNumber;
      sale.shipmentCarrier = known ? known.carrier : carrier;
      return toView(await manager.save(sale));
    });
  }

  /**
   * Die bestätigte Bestellung des laufenden Verkaufs. Nach einer Retoure kann
   * derselbe Artikel woanders verkauft sein: Dann ist der offene Verkauf jünger
   * als die Bestätigung, und die alte Bestellung zählt nicht mehr.
   */
  private async saleId(manager: EntityManager, userId: string, itemId: string): Promise<string | null> {
    const rows: Array<{ id: string }> = await manager.query(
      `
      SELECT d.id
      FROM detected_ebay_sales d
      INNER JOIN marketplace_projections p ON p.id = d.projection_id
      INNER JOIN canonical_listings l ON l.id = p.canonical_listing_id
      INNER JOIN items i ON i.id = $2 AND i.user_id = $1 AND i.status = 'SOLD'
      WHERE d.user_id = $1
        AND d.status = 'confirmed'
        AND (
          (l.item_id = i.id AND EXISTS (
            SELECT 1 FROM item_sales s
            WHERE s.item_id = i.id AND s.restocked = FALSE AND s.created_at <= d.updated_at
          ))
          OR EXISTS (
            SELECT 1 FROM bundle_items bi
            INNER JOIN bundles b ON b.id = bi.bundle_id AND b.status = 'SOLD'
            WHERE bi.item_id = i.id AND b.id = l.bundle_id
          )
        )
      ORDER BY d.sold_at DESC
      LIMIT 1
      `,
      [userId, itemId],
    );
    return rows[0]?.id ?? null;
  }
}

function toView(sale: DetectedEbaySaleEntity): EbayShipmentView {
  return {
    ebayOrderId: sale.ebayOrderId,
    reportedAt: sale.shipmentReportedAt?.toISOString() ?? null,
    trackingNumber: sale.shipmentTrackingNumber,
    carrier: sale.shipmentCarrier,
  };
}
