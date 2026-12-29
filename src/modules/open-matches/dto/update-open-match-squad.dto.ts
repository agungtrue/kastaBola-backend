import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateOpenMatchSquadDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  color?: string | null;
}