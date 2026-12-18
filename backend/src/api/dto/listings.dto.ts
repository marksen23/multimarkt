import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateListingDto {
  @IsUUID('4')
  canonicalListingId: string;

  @IsString()
  @MinLength(1)
  marketplaceId: string;
}

export class ConfirmCancellationDto {
  /** Der Mensch hat die Anzeige selbst beendet. Dann kein API-Aufruf. */
  @IsOptional()
  @IsBoolean()
  manual?: boolean;
}

export class MarkSoldDto {
  @IsNumber()
  @IsPositive()
  @Max(1_000_000)
  reportedPrice: number;

  // Feature-Plan 3.4. Fehlt das Portal, bleibt es bei der bisherigen
  // Verkaufsmeldung ohne Kostenbestandteile (Webhook- und Bestandsclients).
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  portal?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000)
  feeEur?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000)
  shippingEur?: number;

  @IsOptional()
  @IsIn(['estimated', 'actual'])
  feeSource?: 'estimated' | 'actual' | null;

  @IsOptional()
  @IsIn(['estimated', 'actual'])
  shippingSource?: 'estimated' | 'actual' | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000)
  buyerShippingEur?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  paymentMethod?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Das Verkaufsdatum muss die Form JJJJ-MM-TT haben.',
  })
  soldOn?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  buyer?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}
