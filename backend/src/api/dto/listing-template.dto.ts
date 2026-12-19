import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { DELIVERY_MODES, DeliveryMode } from '../../domain/listing/listing-template';

export class UpsertListingTemplateDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  categoryFilter?: string | null;

  @IsOptional()
  @IsIn(DELIVERY_MODES)
  deliveryMode?: DeliveryMode;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500_000)
  weightGrams?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0.1)
  @Max(1000)
  lengthCm?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0.1)
  @Max(1000)
  widthCm?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0.1)
  @Max(1000)
  heightCm?: number | null;

  @IsOptional()
  @IsBoolean()
  logisticsBulky?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  shippingCostEur?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  packageSize?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  pickupNote?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  returnPolicyText?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  paymentMethodNote?: string | null;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class ApplyListingTemplateDto {
  @IsUUID()
  templateId: string;

  @IsOptional()
  @IsBoolean()
  overwrite?: boolean;
}

export class UpdateListingNotesDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  pickupNote?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  returnPolicyText?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  paymentMethodNote?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  shippingCostEur?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  packageSize?: string | null;
}
