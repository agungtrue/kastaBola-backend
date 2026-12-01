import { Controller, Post, Body, Get, Patch, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { RegisterCustomerDto } from './dto/register-customer.dto.js';
import {
  ForgotPasswordDto,
  LoginCustomerDto,
  RefreshTokenDto,
  ResetPasswordDto,
} from './dto/login-customer.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { GoogleLoginDto } from './dto/google-login.dto.js';
import { CompleteProfileDto } from './dto/complete-profile.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('google')
  async loginWithGoogle(@Body() body: GoogleLoginDto) {
    return await this.authService.loginWithGoogle(body.idToken);
  }

  @Post('register')
  async registerCustomer(@Body() dto: RegisterCustomerDto) {
    return await this.authService.registerCustomer(dto);
  }

  @Post('login')
  async loginCustomer(@Body() dto: LoginCustomerDto) {
    return await this.authService.loginCustomer(dto);
  }

  @Post('staff/login')
  async loginStaff(@Body() dto: LoginCustomerDto) {
    return await this.authService.loginStaff(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getProfile(@CurrentUser() user: any) {
    return await this.authService.getMe(user);
  }

  @Post('refresh')
  async refreshToken(@Body() dto: RefreshTokenDto) {
    return await this.authService.refreshToken(dto);
  }

  @Post('forgot-password')
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return await this.authService.forgotPassword(dto.email);
  }

  @Post('reset-password')
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return await this.authService.resetPassword(dto);
  }

  @Patch('complete-profile')
  @UseGuards(JwtAuthGuard)
  async completeProfile(@CurrentUser() user: any, @Body() dto: CompleteProfileDto) {
    return await this.authService.completeProfile(user.id, dto);
  }
}
