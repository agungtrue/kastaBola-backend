import {
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class BankAccountInfoDto {
  @IsString()
  @MaxLength(60)
  bankName!: string;

  @IsString()
  @MaxLength(60)
  accountNumber!: string;

  @IsString()
  @MaxLength(120)
  accountHolder!: string;
}

export class UpdateOrganizerDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  slug?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string | null;

  @IsOptional()
  @IsString()
  bannerUrl?: string | null;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => BankAccountInfoDto)
  bankAccountInfo?: BankAccountInfoDto | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}