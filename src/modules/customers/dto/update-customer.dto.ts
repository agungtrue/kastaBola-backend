import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  PlayerPosition,
  DominantFoot,
} from '../../../common/enums/identity.enum.js';

class FavoriteClubDto {
  @IsString()
  clubId: string;

  isMain: boolean;
}

export class UpdateCustomerDto {
  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @IsString()
  nickname?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  birthDate?: string | null

  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @IsOptional()
  @IsEnum(PlayerPosition)
  preferredPosition?: PlayerPosition;

  @IsOptional()
  @IsEnum(DominantFoot)
  dominantFoot?: DominantFoot;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FavoriteClubDto)
  favoriteClubs?: FavoriteClubDto[];
}