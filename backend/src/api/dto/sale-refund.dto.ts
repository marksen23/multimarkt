import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Echte Gebühr und echte Versandkosten nach dem Abschluss. */
export class UpdateSaleCostsDto {
  @IsNumber()
  @Min(0)
  @Max(1_000_000)
  feeEur: number;

  @IsNumber()
  @Min(0)
  @Max(1_000_000)
  shippingEur: number;
}

/** Volle Retoure oder Teilerstattung. */
export class RecordSaleRefundDto {
  @IsIn(['full', 'partial'])
  kind: 'full' | 'partial';

  @IsNumber()
  @Min(0)
  @Max(1_000_000)
  amountEur: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000)
  feeRefundEur?: number | null;

  @IsOptional()
  @IsString()
  @Matches(DAY, { message: 'Das Erstattungsdatum muss die Form JJJJ-MM-TT haben.' })
  refundedOn?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @IsOptional()
  @IsBoolean()
  restock?: boolean;
}
