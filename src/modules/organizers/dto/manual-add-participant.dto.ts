import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class ManualAddParticipantDto {
  @ValidateIf((o) => !o.customTeamName)
  @IsUUID('4', { message: 'Pilih tim resmi atau isi nama tim custom.' })
  teamId?: string | null;

  @ValidateIf((o) => !o.teamId)
  @IsString()
  @IsNotEmpty({ message: 'Nama tim custom wajib diisi.' })
  @MaxLength(100)
  customTeamName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  captainName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  contactPhone?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  paidAmount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;
}