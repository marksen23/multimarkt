import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Readable } from 'node:stream';
import { DataSource } from 'typeorm';
import { EXPENSE_CATEGORY_LABELS } from '../../domain/sales/expense';
import { buildExpensesCsv, receiptPath, salesArchiveFilename } from '../../domain/sales/sales-archive';
import { inSalesPeriod } from '../../domain/sales/sales-period';
import { buildSalesCsv } from '../../domain/sales/sales-report';
import { StoreZipWriter } from '../../domain/store-zip';
import { ReceiptEntity } from '../../infrastructure/database/entities';
import { SalesOverview, SalesOverviewService } from './sales-overview.service';

export interface SalesArchive {
  filename: string;
  content: Readable;
}

interface ReceiptRow {
  id: string;
  filename: string;
  expense_id: string | null;
  item_id: string | null;
  title: string | null;
  purchased_on: string | null;
}

interface ArchivedReceipt {
  id: string;
  path: string;
}

/** Verkäufe, Ausgaben und Belege eines Zeitraums in einem ZIP. */
@Injectable()
export class SalesArchiveService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly overview: SalesOverviewService,
  ) {}

  async archive(userId: string, periodParam?: string, now = new Date()): Promise<SalesArchive> {
    const report = await this.overview.overview(userId, periodParam, now);
    const { receipts, expensePaths } = this.select(report, await this.receiptRows(userId));
    const documents = [
      { name: 'verkaeufe.csv', bytes: Buffer.from(buildSalesCsv(report.items), 'utf8') },
      { name: 'ausgaben.csv', bytes: Buffer.from(buildExpensesCsv(report.expenses.items, expensePaths), 'utf8') },
    ];
    return {
      filename: salesArchiveFilename(report),
      content: Readable.from(this.chunks(userId, documents, receipts, now), { objectMode: false }),
    };
  }

  /** Belege kommen einzeln aus der Datenbank, nie alle zugleich in den Speicher. */
  private async *chunks(
    userId: string,
    documents: Array<{ name: string; bytes: Buffer }>,
    receipts: ArchivedReceipt[],
    now: Date,
  ): AsyncGenerator<Buffer> {
    const zip = new StoreZipWriter(now);
    for (const document of documents) yield zip.add(document);
    for (const receipt of receipts) {
      const row = await this.dataSource.getRepository(ReceiptEntity).findOne({
        where: { id: receipt.id, userId },
        select: { id: true, content: true },
      });
      // Während des Downloads gelöscht.
      if (row) yield zip.add({ name: receipt.path, bytes: row.content });
    }
    yield zip.end();
  }

  /**
   * Ausgaben zählen nach ihrem Tag. Ein Einkauf gehört dazu, wenn er in den
   * Zeitraum fällt oder sein Artikel darin verkauft wurde.
   */
  private select(
    report: SalesOverview,
    rows: ReceiptRow[],
  ): { receipts: ArchivedReceipt[]; expensePaths: Map<string, string[]> } {
    const expenses = new Map(report.expenses.items.map((expense) => [expense.id, expense]));
    const soldItems = new Set(report.items.map((item) => item.id));
    const taken = new Set<string>();
    const expensePaths = new Map<string, string[]>();
    const receipts: ArchivedReceipt[] = [];
    for (const row of rows) {
      const expense = row.expense_id ? expenses.get(row.expense_id) : undefined;
      if (expense) {
        const label = expense.note ?? EXPENSE_CATEGORY_LABELS[expense.category];
        const path = receiptPath('ausgaben', { day: expense.spentOn, label, filename: row.filename }, taken);
        expensePaths.set(expense.id, [...(expensePaths.get(expense.id) ?? []), path]);
        receipts.push({ id: row.id, path });
      } else if (row.item_id && row.purchased_on && (soldItems.has(row.item_id) || inSalesPeriod(row.purchased_on, report))) {
        const label = row.title ?? `Artikel ${row.item_id.slice(0, 8)}`;
        receipts.push({
          id: row.id,
          path: receiptPath('einkauf', { day: row.purchased_on, label, filename: row.filename }, taken),
        });
      }
    }
    return { receipts, expensePaths };
  }

  /** Ohne Kaufdatum gilt der Tag, an dem der Artikel erfasst wurde. */
  private receiptRows(userId: string): Promise<ReceiptRow[]> {
    return this.dataSource.query(
      `
      SELECT r.id,
             r.filename,
             r.expense_id,
             r.item_id,
             i.title,
             to_char(
               COALESCE(i.purchase_date, (i.created_at AT TIME ZONE 'Europe/Berlin')::date),
               'YYYY-MM-DD'
             ) AS purchased_on
      FROM receipts r
      LEFT JOIN items i ON i.id = r.item_id
      WHERE r.user_id = $1
      ORDER BY r.created_at ASC, r.id ASC
      `,
      [userId],
    );
  }
}
