import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ExpenseEntity, ItemEntity, ReceiptEntity } from '../../infrastructure/database/entities';
import { prepareReceipt } from './receipt-file';

export const RECEIPTS_PER_OWNER = 10;

/** Genau eins von beiden ist gesetzt. */
export interface ReceiptOwner {
  expenseId?: string;
  itemId?: string;
}

export interface ReceiptView {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

@Injectable()
export class ReceiptService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async list(userId: string, owner: ReceiptOwner): Promise<ReceiptView[]> {
    const rows = await this.receipts.find({
      where: { userId, ...ownerColumn(owner) },
      order: { createdAt: 'ASC' },
    });
    return rows.map(toView);
  }

  async add(userId: string, owner: ReceiptOwner, upload: { buffer: Buffer; originalname: string }): Promise<ReceiptView> {
    const column = ownerColumn(owner);
    const known = owner.expenseId
      ? await this.dataSource.manager.existsBy(ExpenseEntity, { id: owner.expenseId, userId })
      : await this.dataSource.manager.existsBy(ItemEntity, { id: owner.itemId, userId });
    if (!known) throw new NotFoundException('Wozu der Beleg gehört, gibt es nicht mehr.');
    if ((await this.receipts.countBy({ userId, ...column })) >= RECEIPTS_PER_OWNER) {
      throw new BadRequestException(`Mehr als ${RECEIPTS_PER_OWNER} Belege gehen hier nicht.`);
    }
    const file = await prepareReceipt(upload.buffer, upload.originalname);
    return toView(
      await this.receipts.save(
        this.receipts.create({ userId, expenseId: null, itemId: null, ...column, ...file, sizeBytes: file.content.length }),
      ),
    );
  }

  async file(userId: string, id: string): Promise<ReceiptEntity> {
    const receipt = await this.receipts.findOne({
      where: { id, userId },
      select: { id: true, mimeType: true, content: true },
    });
    if (!receipt) throw missing();
    return receipt;
  }

  async remove(userId: string, id: string): Promise<void> {
    const { affected } = await this.receipts.delete({ id, userId });
    if (!affected) throw missing();
  }

  private get receipts() {
    return this.dataSource.getRepository(ReceiptEntity);
  }
}

function ownerColumn(owner: ReceiptOwner): { expenseId: string } | { itemId: string } {
  if (owner.expenseId && !owner.itemId) return { expenseId: owner.expenseId };
  if (owner.itemId && !owner.expenseId) return { itemId: owner.itemId };
  throw new BadRequestException('Ein Beleg gehört zu genau einer Ausgabe oder einem Artikel.');
}

function missing(): NotFoundException {
  return new NotFoundException('Diesen Beleg gibt es nicht mehr.');
}

function toView(row: ReceiptEntity): ReceiptView {
  return {
    id: row.id,
    filename: row.filename,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt.toISOString(),
  };
}
