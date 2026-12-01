import { IsEmail, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';
import { PlayerPosition } from '../../../common/enums/identity.enum.js';

export class AddPlayerDto {
  @IsNotEmpty({ message: 'Email atau No HP wajib diisi' })
  @IsString()
  identifier: string;

  @IsNotEmpty({ message: 'Nomor punggung wajib diisi' })
  @IsInt()
  @Min(1)
  @Max(99)
  jerseyNumber: number;

  @IsOptional()
  @IsEnum(PlayerPosition)
  position?: PlayerPosition;

  @IsOptional()
  isCaptain?: boolean;
}