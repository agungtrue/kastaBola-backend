import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class UpdateEventInfoDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  venueName?: string;

  @IsOptional()
  @IsString()
  pitchName?: string;

  @IsOptional()
  @IsString()
  bannerUrl?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsNumber()
  @Min(15)
  durationMinutes?: number;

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
}