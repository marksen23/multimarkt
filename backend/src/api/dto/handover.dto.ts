import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { SETTABLE_HANDOVER_STATUSES } from '../../domain/sales/handover';
import type { SettableHandoverStatus } from '../../domain/sales/handover';

export class UpdateHandoverDto {
  @IsIn(SETTABLE_HANDOVER_STATUSES)
  status: SettableHandoverStatus;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  trackingNumber?: string | null;
}
