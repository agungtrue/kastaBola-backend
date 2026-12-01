import { IsNotEmpty, IsOptional, IsString, IsObject } from 'class-validator';

export class CreateOrganizerDto {
  @IsNotEmpty({ message: 'Nama komunitas / EO wajib diisi' })
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  bankAccountInfo?: {
    bankName: string;
    accountNumber: string;
    accountHolder: string;
  };
}