import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';

export class LoginCustomerDto {
  @IsNotEmpty({ message: 'Email atau Nomor HP wajib diisi' })
  @IsString()
  emailOrPhone: string;

  @IsNotEmpty()
  @IsString()
  password: string;
}

export class RefreshTokenDto {
  @IsNotEmpty()
  @IsString()
  refreshToken: string;
}

export class ForgotPasswordDto {
  @IsNotEmpty()
  @IsString()
  email: string;
}

export class ResetPasswordDto {
  @IsNotEmpty()
  @IsString()
  resetToken: string;

  @IsNotEmpty()
  @MinLength(6)
  newPassword: string;
}