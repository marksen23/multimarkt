import { IsOptional, IsUUID } from 'class-validator';

/** Genau eins von beiden, das prüft der Service. */
export class ReceiptOwnerDto {
  @IsOptional()
  @IsUUID()
  expenseId?: string;

  @IsOptional()
  @IsUUID()
  itemId?: string;
}
