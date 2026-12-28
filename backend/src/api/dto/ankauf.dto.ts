import { IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { ANKAUF_RADIUS_OPTIONS_KM } from '../../domain/ankauf/search-place';

export class UpdateAnkaufProfileDto {
  @IsString()
  @Matches(/^\d{5}$/, { message: 'Die PLZ braucht fünf Ziffern.' })
  postalCode: string;

  @IsInt()
  @IsIn([...ANKAUF_RADIUS_OPTIONS_KM], { message: 'Dieser Umkreis ist nicht vorgesehen.' })
  radiusKm: number;
}

export class AnkaufSearchRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  keywords?: string;
}

export class CreateAnkaufWatchDto {
  @IsString()
  @MaxLength(100, { message: 'Der Suchbegriff darf höchstens 100 Zeichen haben.' })
  keywords: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Der Höchstpreis braucht einen Betrag in Euro.' })
  @Min(1, { message: 'Der Höchstpreis muss mindestens 1 € sein.' })
  @Max(100_000)
  maxPriceEur: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Der Mindestpreis braucht einen Betrag in Euro.' })
  @Min(0)
  minPriceEur?: number | null;
}
