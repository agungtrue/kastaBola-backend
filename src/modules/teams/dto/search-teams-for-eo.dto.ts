import { IsOptional, IsString, IsUUID, MinLength, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class SearchTeamsForEoDto {
  @IsString()
  @MinLength(2, { message: 'Kata kunci pencarian minimal 2 karakter.' })
  q: string;

  @IsOptional()
  @IsUUID('4', { message: 'eventId harus berupa UUID yang valid.' })
  eventId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  limit?: number = 10;
}