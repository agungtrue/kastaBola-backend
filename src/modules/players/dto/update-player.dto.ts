import {
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  DominantFoot,
  PlayerPosition,
} from '../../../common/enums/identity.enum.js';

export class PlayerSocialMediaDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  instagram?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  tiktok?: string | null;
}

export class UpdatePlayerDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  fullName?: string;

  @IsOptional()
  @IsUUID('4', { message: 'Format primaryTeamId tidak valid.' })
  primaryTeamId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  nickname?: string;

  @IsOptional()
  @IsEnum(PlayerPosition)
  position?: PlayerPosition;

  @IsOptional()
  @IsEnum(DominantFoot)
  dominantFoot?: DominantFoot;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  avatarUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  bannerUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string | null;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => PlayerSocialMediaDto)
  socialMedia?: PlayerSocialMediaDto | null;
}