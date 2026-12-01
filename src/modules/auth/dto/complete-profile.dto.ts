import { IsEnum, IsOptional, IsString, Matches } from 'class-validator';
import {
  DominantFoot,
  Gender,
  PlayerPosition,
} from '../../../common/enums/identity.enum.js';

export class CompleteProfileDto {
  @IsOptional()
  @IsString()
  @Matches(/^(08|\+62|62)[0-9]{8,13}$/, {
    message: 'Format nomor WhatsApp/HP tidak valid (contoh: 081234567890).',
  })
  phone?: string;

  @IsOptional()
  @IsString()
  nickname?: string;

  @IsOptional()
  @IsEnum(PlayerPosition)
  preferredPosition?: PlayerPosition;

  @IsOptional()
  @IsEnum(DominantFoot)
  dominantFoot?: DominantFoot;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;
}