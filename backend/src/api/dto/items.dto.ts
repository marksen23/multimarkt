import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { RESERVED_FOR_MAX } from '../../domain/listing/reservation';
import { PHOTO_SHOTS, PhotoShot } from '../../domain/photo-quality/photo-briefing';

export const STORAGE_LOCATION_MAX = 120;

export class CreateItemDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(STORAGE_LOCATION_MAX)
  storageLocation?: string;
}

export const PRIVATE_NOTE_MAX = 1000;

export class UpdatePrivateNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(PRIVATE_NOTE_MAX)
  privateNote?: string | null;
}

export class UpdateStorageLocationDto {
  @IsOptional()
  @IsString()
  @MaxLength(STORAGE_LOCATION_MAX)
  storageLocation?: string | null;
}

export class BulkStorageLocationDto extends UpdateStorageLocationDto {
  @IsArray()
  @ArrayNotEmpty({ message: 'Wähle mindestens einen Artikel.' })
  @ArrayMaxSize(200, { message: 'Höchstens 200 Artikel auf einmal.' })
  @IsUUID(undefined, { each: true })
  itemIds: string[];
}

export class ReserveItemDto {
  @IsString()
  @Matches(/\S/, { message: 'Für wen ist der Artikel reserviert?' })
  @MaxLength(RESERVED_FOR_MAX)
  reservedFor: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Die Frist muss die Form JJJJ-MM-TT haben.' })
  reservedUntil: string;
}

export class ConfirmTruthDto {
  // Doc 03 §4: fehlt dieses Feld, blockiert der StateGuardService selbst
  // (422) — die Validierung hier ist nur die erste, schnellste Fehlerquelle
  // (400 statt 422), keine Verlagerung der eigentlichen Invariante.
  @IsString()
  @MinLength(1)
  condition: string;
}

export class PrepareListingDto {
  @IsNumber()
  @IsPositive()
  sellingPrice: number;

  @IsOptional()
  @IsString()
  descriptionText?: string;
}

export class ConfirmAttributeDto {
  // Optional: fehlt, wird der bestehende (INFERRED) Wert unverändert
  // übernommen — nur die Provenienz hebt sich auf USER_CONFIRMED ("Stimmt"-
  // Button). Gesetzt: Nutzer korrigiert/ergänzt den Wert direkt.
  @IsOptional()
  @IsString()
  @MinLength(1)
  value?: string;
}

export class ReanalyzeItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  hint?: string;
}

export class UpdateTitleDto {
  @IsString()
  @MinLength(1)
  title: string;
}

/** Zuordnung einer Aufnahme. `null` nimmt die Zuordnung zurück und blockiert nichts. */
export class AssignPhotoShotDto {
  @IsOptional()
  @IsIn(PHOTO_SHOTS)
  shot?: PhotoShot | null;

  /** true zeigt die verbesserte Fassung, false das hochgeladene Original. */
  @IsOptional()
  @IsBoolean()
  preferEnhanced?: boolean;
}

export class ReorderPhotosDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  photoIds: string[];
}

export class BundleItemsDto {
  @IsString()
  @MinLength(1)
  title: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  itemIds: string[];
}

export class ChannelCardInputDto {
  @IsIn(['KLEINANZEIGEN', 'VINTED', 'EBAY'])
  marketplaceId: 'KLEINANZEIGEN' | 'VINTED' | 'EBAY';

  @IsString()
  @MinLength(1)
  title: string;

  @IsString()
  @MinLength(1)
  descriptionText: string;

  @IsNumber()
  @IsPositive()
  suggestedPrice: number;
}

export class SaveChannelPackageDto {
  @IsArray()
  @ArrayMinSize(3)
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => ChannelCardInputDto)
  cards: ChannelCardInputDto[];
}
