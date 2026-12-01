import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import {
  EventStatus,
  EventType,
} from '../../../common/enums/identity.enum.js';
import { RegistrationStatus } from '../entities/event-registration.entity.js';

export class ApplyEventDto {
  // Wajib diisi jika eventType === FEO_MATCH atau MINI_LEAGUE
  @IsOptional()
  @IsUUID()
  teamId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  paymentProofUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateRegistrationStatusDto {
  @IsEnum(RegistrationStatus)
  status: RegistrationStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateEventDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  title?: string;

  @IsOptional()
  @IsEnum(EventType)
  eventType?: EventType;

  @IsOptional()
  @IsEnum(EventStatus)
  status?: EventStatus;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  bannerUrl?: string | null;

  @IsOptional()
  @IsNumber()
  regionId?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  venueName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  pitchName?: string | null;

  @IsOptional()
  @IsString()
  address?: string | null;

  @IsOptional()
  @IsDateString()
  eventDate?: string;

  @IsOptional()
  @IsInt()
  @Min(15)
  durationMinutes?: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  gameFormat?: string;

  @IsOptional()
  @IsBoolean()
  includeReferee?: boolean;

  @IsOptional()
  @IsBoolean()
  includePhotographer?: boolean;

  @IsOptional()
  @IsBoolean()
  includeWater?: boolean;

  @IsOptional()
  @IsBoolean()
  includeBibs?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  pricePerSlot?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  pricePerTeam?: number;

  @IsOptional()
  @IsInt()
  @Min(2)
  maxSlots?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  pitchCost?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  refereeFee?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  photographerFee?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  otherCosts?: number;
}