import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { ActorContext } from '../../domain/actor-context';
import { computeSaleCloseout } from '../../domain/pricing/sale-closeout';
import { roundMoney } from '../../domain/pricing/expected-margin';
import { adjustSaleMoney, type RefundKind, type SaleRefundInput } from '../../domain/sales/sale-adjustment';
import { resolveSaleDate } from '../../domain/sales/sale-date';
import { ItemEntity, ItemSaleEntity, SaleRefundEntity } from '../../infrastructure/database/entities';
import { StateGuardService } from '../state-guard/state-guard.service';

export interface SaleCostUpdate {
  feeEur: number;
  shippingEur: number;
}

export interface SaleRefundDraft {
  kind: RefundKind;
  amountEur: number;
  feeRefundEur?: number | null;
  refundedOn?: string | null;
  note?: string | null;
  restock?: boolean;
}

export interface SaleRecordView {
  saleId: string;
  itemId: string;
  proceedsEur: number;
  feeEur: number;
  feeSource: 'estimated' | 'actual';
  shippingEur: number;
  shippingSource: 'estimated' | 'actual';
  buyerShippingEur: number | null;
  purchasePriceEur: number | null;
  netProfitEur: number | null;
  portal: string;
  saleDate: string | null;
  buyer: string | null;
  notes: string | null;
  restocked: boolean;
  fullyRefunded: boolean;
  partiallyRefunded: boolean;
  refundedAmountEur: number;
  feeRefundEur: number;
  refundedOn: string | null;
  countsForDac7: boolean;
  refunds: Array<{
    id: string;
    kind: RefundKind;
    refundedOn: string;
    amountEur: number;
    feeRefundEur: number | null;
    note: string | null;
    restock: boolean;
  }>;
}

/**
 * Korrigiert Gebühr und Versand nach dem Abschluss und schreibt Retouren.
 * Der Artikelstatus bleibt SOLD, außer der Nutzer legt den Artikel bei
 * einer vollen Retoure ausdrücklich zurück ins Lager.
 */
@Injectable()
export class SaleRefundService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly stateGuard: StateGuardService,
  ) {}

  async forItem(userId: string, itemId: string): Promise<SaleRecordView | null> {
    const sale = await this.dataSource.manager.findOne(ItemSaleEntity, {
      where: { userId, itemId, restocked: false },
    });
    if (!sale) return null;
    const refunds = await this.dataSource.manager.find(SaleRefundEntity, {
      where: { saleId: sale.id },
      order: { refundedOn: 'ASC', createdAt: 'ASC' },
    });
    return toView(sale, refunds);
  }

  async updateCosts(userId: string, saleId: string, input: SaleCostUpdate): Promise<SaleRecordView> {
    return this.dataSource.transaction(async (manager) => {
      const sale = await this.lockSale(manager, userId, saleId);
      const result = computeSaleCloseout({
        proceedsEur: sale.proceedsEur,
        feeEur: input.feeEur,
        shippingEur: input.shippingEur,
        purchasePriceEur: sale.purchasePriceEur,
      });
      sale.feeEur = result.feeEur;
      sale.shippingEur = result.shippingEur;
      sale.feeSource = 'actual';
      sale.shippingSource = 'actual';
      sale.netProfitEur = result.netProfitEur;
      await manager.save(sale);
      if (!sale.restocked) await this.mirrorCosts(manager, sale);
      const refunds = await manager.find(SaleRefundEntity, {
        where: { saleId: sale.id },
        order: { refundedOn: 'ASC', createdAt: 'ASC' },
      });
      return toView(sale, refunds);
    });
  }

  async recordRefund(
    userId: string,
    saleId: string,
    input: SaleRefundDraft,
    actor: ActorContext,
  ): Promise<SaleRecordView> {
    return this.dataSource.transaction(async (manager) => {
      const sale = await this.lockSale(manager, userId, saleId);
      const existing = await manager.find(SaleRefundEntity, {
        where: { saleId: sale.id },
        order: { refundedOn: 'ASC', createdAt: 'ASC' },
      });
      const resolved = resolveSaleDate(input.refundedOn, new Date());
      if (!resolved.ok) throw new BadRequestException(resolved.message);
      if (sale.saleDate && resolved.date < sale.saleDate) {
        throw new BadRequestException('Die Erstattung liegt vor dem Verkaufstag.');
      }
      const amount = roundMoney(input.amountEur);
      const feeRefund = input.feeRefundEur == null ? null : roundMoney(input.feeRefundEur);
      this.assertRefund(sale, existing, { ...input, amountEur: amount, feeRefundEur: feeRefund });
      const item = await manager.findOne(ItemEntity, {
        where: { id: sale.itemId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!item) throw new NotFoundException('Den Artikel gibt es nicht mehr.');
      const restock = input.restock === true;
      if (restock) await this.assertRestock(manager, item);

      const refund = await manager.save(
        manager.create(SaleRefundEntity, {
          saleId: sale.id,
          userId: sale.userId,
          itemId: sale.itemId,
          kind: input.kind,
          refundedOn: resolved.date,
          amountEur: amount,
          feeRefundEur: feeRefund,
          note: blankToNull(input.note),
          restock,
        }),
      );
      if (restock) {
        const returned = await this.stateGuard.transitionItemWithManager(manager, item.id, {
          type: 'RETURN_TO_INVENTORY',
          actor,
        });
        clearSaleMirror(returned);
        await manager.save(returned);
        sale.restocked = true;
        await manager.save(sale);
      }
      return toView(sale, [...existing, refund]);
    });
  }

  private async lockSale(manager: EntityManager, userId: string, saleId: string): Promise<ItemSaleEntity> {
    const sale = await manager.findOne(ItemSaleEntity, {
      where: { id: saleId, userId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!sale) throw new NotFoundException('Den Verkauf gibt es nicht.');
    return sale;
  }

  private assertRefund(
    sale: ItemSaleEntity,
    existing: SaleRefundEntity[],
    input: { kind: RefundKind; amountEur: number; feeRefundEur: number | null; restock?: boolean },
  ): void {
    if (existing.some((refund) => refund.kind === 'full')) {
      throw new BadRequestException('Für diesen Verkauf ist schon eine volle Retoure erfasst.');
    }
    if (!(input.amountEur > 0)) {
      throw new BadRequestException('Der Erstattungsbetrag muss größer als 0 € sein.');
    }
    const already = roundMoney(existing.reduce((sum, refund) => sum + refund.amountEur, 0));
    const remaining = roundMoney(sale.proceedsEur - already);
    if (input.amountEur - remaining > 0.001) {
      throw new BadRequestException('Die Erstattung ist höher als der noch offene Erlös.');
    }
    if (input.kind === 'full' && Math.abs(input.amountEur - remaining) > 0.001) {
      throw new BadRequestException(
        'Eine volle Retoure erstattet den noch offenen Erlös. Für einen kleineren Betrag nimm Teilerstattung.',
      );
    }
    const feeAlready = roundMoney(existing.reduce((sum, refund) => sum + (refund.feeRefundEur ?? 0), 0));
    const feeNext = roundMoney(feeAlready + (input.feeRefundEur ?? 0));
    if (feeNext - sale.feeEur > 0.001) {
      throw new BadRequestException('Die erstattete Gebühr ist höher als die erfasste Gebühr.');
    }
    if (input.restock && input.kind !== 'full') {
      throw new BadRequestException('Zurück ins Lager geht nur bei einer vollen Retoure.');
    }
    if (input.restock && sale.restocked) {
      throw new BadRequestException('Der Artikel ist schon zurück im Lager.');
    }
  }

  private async assertRestock(manager: EntityManager, item: ItemEntity): Promise<void> {
    if (item.status !== 'SOLD') {
      throw new BadRequestException('Zurück ins Lager geht nur bei einem verkauften Artikel.');
    }
    const bundles: Array<{ id: string }> = await manager.query(
      `
      SELECT b.id
      FROM bundle_items bi
      INNER JOIN bundles b ON b.id = bi.bundle_id
      WHERE bi.item_id = $1 AND b.status = 'SOLD'
      LIMIT 1
      `,
      [item.id],
    );
    if (bundles.length > 0) {
      throw new BadRequestException(
        'Der Artikel gehört zu einem verkauften Bündel und kann nicht einzeln zurück ins Lager.',
      );
    }
  }

  private async mirrorCosts(manager: EntityManager, sale: ItemSaleEntity): Promise<void> {
    const item = await manager.findOne(ItemEntity, {
      where: { id: sale.itemId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!item || item.saleProceedsEur == null) return;
    item.saleFeeEur = sale.feeEur;
    item.saleFeeSource = sale.feeSource;
    item.saleShippingEur = sale.shippingEur;
    item.saleShippingSource = sale.shippingSource;
    item.saleNetProfitEur = sale.netProfitEur;
    await manager.save(item);
  }
}

function toView(sale: ItemSaleEntity, refunds: SaleRefundEntity[]): SaleRecordView {
  const inputs: SaleRefundInput[] = refunds.map((refund) => ({
    kind: refund.kind,
    amountEur: refund.amountEur,
    feeRefundEur: refund.feeRefundEur,
    refundedOn: isoDay(refund.refundedOn),
    note: refund.note,
  }));
  const money = adjustSaleMoney({
    proceedsEur: sale.proceedsEur,
    feeEur: sale.feeEur,
    shippingEur: sale.shippingEur,
    purchasePriceEur: sale.purchasePriceEur,
    netProfitEur: sale.netProfitEur,
    restocked: sale.restocked,
    refunds: inputs,
  });
  return {
    saleId: sale.id,
    itemId: sale.itemId,
    proceedsEur: sale.proceedsEur,
    feeEur: sale.feeEur,
    feeSource: sale.feeSource,
    shippingEur: sale.shippingEur,
    shippingSource: sale.shippingSource,
    buyerShippingEur: sale.buyerShippingEur,
    purchasePriceEur: sale.purchasePriceEur,
    netProfitEur: money.netProfitEur,
    portal: sale.portal,
    saleDate: isoDay(sale.saleDate),
    buyer: sale.buyer,
    notes: sale.notes,
    restocked: sale.restocked,
    fullyRefunded: money.fullyRefunded,
    partiallyRefunded: money.partiallyRefunded,
    refundedAmountEur: money.refundedAmountEur,
    feeRefundEur: money.feeRefundEur,
    refundedOn: money.refundedOn,
    countsForDac7: money.countsForDac7,
    refunds: refunds.map((refund) => ({
      id: refund.id,
      kind: refund.kind,
      refundedOn: isoDay(refund.refundedOn) ?? '',
      amountEur: refund.amountEur,
      feeRefundEur: refund.feeRefundEur,
      note: refund.note,
      restock: refund.restock,
    })),
  };
}

function clearSaleMirror(item: ItemEntity): void {
  item.reservedFor = null;
  item.reservedUntil = null;
  item.saleProceedsEur = null;
  item.salePortal = null;
  item.saleFeeEur = null;
  item.saleFeeSource = null;
  item.saleShippingEur = null;
  item.saleShippingSource = null;
  item.saleBuyerShippingEur = null;
  item.salePaymentMethod = null;
  item.salePurchasePriceEur = null;
  item.saleNetProfitEur = null;
  item.saleDate = null;
  item.saleBuyer = null;
  item.saleNotes = null;
  item.soldAt = null;
  item.handoverStatus = 'open';
  item.handedOverAt = null;
  item.trackingNumber = null;
}

function blankToNull(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function isoDay(value: Date | string | null): string | null {
  if (value == null) return null;
  const iso = (typeof value === 'string' ? value : value.toISOString()).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : null;
}
