import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import type { ExpenseInput, ExpenseView } from '../../domain/sales/expense';
import { resolveSaleDate } from '../../domain/sales/sale-date';
import type { SalesRange } from '../../domain/sales/sales-period';
import { ExpenseEntity } from '../../infrastructure/database/entities';

@Injectable()
export class ExpenseService {
  constructor(
    @InjectRepository(ExpenseEntity) private readonly expenses: Repository<ExpenseEntity>,
  ) {}

  /** Neueste zuerst. Ohne Grenzen alle. */
  async list(userId: string, range: SalesRange): Promise<ExpenseView[]> {
    const rows = await this.expenses.find({
      where: {
        userId,
        ...(range.from != null && range.to != null ? { spentOn: Between(range.from, range.to) } : {}),
      },
      order: { spentOn: 'DESC', createdAt: 'DESC' },
    });
    return rows.map(toView);
  }

  async create(userId: string, input: ExpenseInput): Promise<ExpenseView> {
    const expense = await this.expenses.save(this.expenses.create({ userId, ...values(input) }));
    return toView({ ...expense, receiptCount: 0 });
  }

  async update(userId: string, id: string, input: ExpenseInput): Promise<ExpenseView> {
    const expense = await this.expenses.findOneBy({ id, userId });
    if (!expense) throw missing();
    return toView(await this.expenses.save(Object.assign(expense, values(input))));
  }

  async remove(userId: string, id: string): Promise<void> {
    const { affected } = await this.expenses.delete({ id, userId });
    if (!affected) throw missing();
  }
}

function values(input: ExpenseInput): Pick<ExpenseEntity, 'spentOn' | 'amountEur' | 'category' | 'note'> {
  const day = resolveSaleDate(input.spentOn, new Date());
  if (!day.ok) throw new BadRequestException('Das Datum muss ein gültiger Tag und darf nicht in der Zukunft liegen.');
  return {
    spentOn: day.date,
    amountEur: input.amountEur,
    category: input.category,
    note: input.note?.trim() || null,
  };
}

function missing(): NotFoundException {
  return new NotFoundException('Diese Ausgabe gibt es nicht mehr.');
}

function toView(row: ExpenseEntity): ExpenseView {
  return {
    id: row.id,
    spentOn: row.spentOn,
    amountEur: row.amountEur,
    category: row.category,
    note: row.note,
    receiptCount: row.receiptCount,
  };
}
