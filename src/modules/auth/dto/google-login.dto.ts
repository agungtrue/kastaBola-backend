import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GoogleLoginDto {
  @IsString({ message: 'Google ID token harus berupa string.' })
  @IsNotEmpty({ message: 'Google ID token wajib dikirim.' })
  idToken: string;

  @IsOptional()
  @IsString()
  callbackUrl?: string;
}