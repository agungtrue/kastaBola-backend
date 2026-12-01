import { IsUUID, IsEnum, IsOptional, IsString } from 'class-validator';
import { PlanType } from '../../../common/enums/subscription.enum.js';

export class CreateCheckoutDto {
  @IsUUID()
  planId: string;

  @IsOptional()
  @IsUUID()
  organizerId?: string;

  // Wajib diisi jika melakukan transaksi Pay-Per-Event (Match Pass)
  @IsOptional()
  @IsUUID()
  eventId?: string;
}