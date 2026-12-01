import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateTeamDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(10)
  shortCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  logoUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  bannerUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  homeground?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  establishedYear?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  captainName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  captainPhone?: string | null;

  @IsOptional()
  @IsBoolean()
  openSparring?: boolean;

  @IsOptional()
  @IsBoolean()
  openRecruitment?: boolean;
}