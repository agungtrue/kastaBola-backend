import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export enum DrawFormat {
  ROUND_ROBIN = 'ROUND_ROBIN', // Semua ketemu semua 1x (Trofeo / Mini League)
  DOUBLE_ROUND_ROBIN = 'DOUBLE_ROUND_ROBIN', // Home & Away (2x pertemuan)
  KNOCKOUT = 'KNOCKOUT', // Sistem Gugur / Bracket
  LEAGUE_KNOCKOUT = 'LEAGUE_KNOCKOUT', // Klasemen N-match (diundi) + Top 4 Semifinal & Final
}

export class GenerateScheduleDto {
  @IsOptional()
  @IsEnum(DrawFormat, {
    message: 'Format jadwal harus ROUND_ROBIN, DOUBLE_ROUND_ROBIN, atau KNOCKOUT.',
  })
  format?: DrawFormat;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4)
  rounds?: number = 1; // Jumlah putaran/leg untuk format Round-Robin (1x, 2x, 3x ketemu)

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(720)
  rentalDurationMinutes?: number;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'Format jam mulai harus HH:mm (contoh: 19:00).',
  })
  startTime?: string = '19:00';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(120)
  matchDurationMinutes?: number = 20;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(60)
  breakMinutes?: number = 5;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  pitchCount?: number = 1;

  @IsOptional()
  @IsBoolean()
  autoFitDuration?: boolean = false;

  @IsOptional()
  @IsBoolean()
  shuffle?: boolean = true;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  matchesPerTeam?: number = 3;

  @IsOptional()
  @IsBoolean()
  includeThirdPlace?: boolean = false;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(8)
  groupCount?: number = 1; // Default: 1 (single league), bisa 2 (Grup A-B), 4 (Grup A-D), dst.
}
