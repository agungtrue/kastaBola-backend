import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, IsBoolean, Min, IsArray } from 'class-validator';
import { Type } from 'class-transformer';
import { EventType } from '../../../common/enums/identity.enum.js';

export class CreateEventDto {
  @IsNotEmpty({ message: 'Judul event wajib diisi' })
  @IsString()
  title: string;

  @IsEnum(EventType)
  eventType: EventType;

  @IsNotEmpty({ message: 'Nama venue / lapangan wajib diisi' })
  @IsString()
  venueName: string;

  @IsOptional()
  @IsString()
  pitchName?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @Type(() => Date)
  @IsNotEmpty()
  eventDate: Date;

  @IsInt()
  @Min(30)
  durationMinutes: number;

  @IsString()
  gameFormat: string;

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
  @IsBoolean()
  includeFirstAid?: boolean;

  @IsOptional()
  @IsBoolean()
  includeLaundry?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  additionalFacilities?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  matchRules?: string[];

  @IsInt()
  @Min(0)
  pricePerSlot: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  pricePerTeam?: number;

  @IsInt()
  @Min(2)
  maxSlots: number;

  @IsInt()
  @Min(0)
  pitchCost: number;

  @IsInt()
  @Min(0)
  refereeFee: number;

  @IsInt()
  @Min(0)
  photographerFee: number;

  @IsInt()
  @Min(0)
  otherCosts: number;
}
