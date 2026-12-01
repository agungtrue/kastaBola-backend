import { IsBoolean, IsInt, IsOptional, Min } from 'class-validator';

export class UpdateBasicScoreDto {
  @IsInt()
  @Min(0)
  homeScore: number;

  @IsInt()
  @Min(0)
  awayScore: number;

  // True jika pertandingan langsung diselesaikan (FT) & disinkronkan ke status Event
  @IsOptional()
  @IsBoolean()
  finalize?: boolean;
}