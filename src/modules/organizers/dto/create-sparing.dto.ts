import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SportType } from '../../../common/enums/identity.enum.js';

export enum SparingCreationMode {
  OPEN_SPARING = 'OPEN_SPARING', // Cari Lawan (Slot 2 dibuka publik)
  INSTANT_KICKOFF = 'INSTANT_KICKOFF', // Lawan sudah ada -> langsung jadi 1 match
}

export class CreateSparingDto {
  @IsEnum(SparingCreationMode)
  mode: SparingCreationMode;

  @IsUUID()
  @IsNotEmpty({ message: 'Tim tuan rumah wajib dipilih' })
  homeTeamId: string;

  // Digunakan jika mode === INSTANT_KICKOFF & lawan adalah tim resmi KB
  @IsOptional()
  @IsUUID()
  awayTeamId?: string;

  // Digunakan jika mode === INSTANT_KICKOFF & lawan belum punya akun KB (CUSTOM_TEMP)
  @IsOptional()
  @IsString()
  customAwayTeamName?: string;

  @IsOptional()
  @IsString()
  awayCaptainName?: string;

  @IsOptional()
  @IsString()
  awayContactPhone?: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsEnum(SportType)
  sportType?: SportType;

  @IsString()
  @IsNotEmpty({ message: 'Format permainan wajib diisi (misal 7v7)' })
  gameFormat: string;

  @IsString()
  @IsNotEmpty({ message: 'Nama venue / lapangan wajib diisi' })
  venueName: string;

  @IsOptional()
  @IsString()
  pitchName?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @Type(() => Date)
  @IsNotEmpty({ message: 'Waktu pertandingan wajib diisi' })
  eventDate: Date;

  @IsInt()
  @Min(30)
  durationMinutes: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  pricePerTeam?: number; // Patungan biaya lapangan per tim (opsional)

  @IsOptional()
  @IsString()
  bannerUrl?: string;

  @IsOptional()
  @IsBoolean()
  includeReferee?: boolean;

  @IsOptional()
  @IsBoolean()
  includePhotographer?: boolean;

  @IsOptional()
  @IsBoolean()
  includeWater?: boolean;

  @IsOptional()
  @IsBoolean()
  includeBibs?: boolean;
}