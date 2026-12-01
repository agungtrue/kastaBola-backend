import { Controller, Get, Patch, Body, UseGuards, Request } from '@nestjs/common';
import { CustomersService } from './customers.service.js';
import { UpdateCustomerDto } from './dto/update-customer.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

@Controller('customers')
@UseGuards(JwtAuthGuard)
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get('me')
  async getMe(@Request() req: any) {
    return this.customersService.getProfile(req.user.id);
  }

  @Patch('me')
  async updateMe(@Request() req: any, @Body() dto: UpdateCustomerDto) {
    return this.customersService.updateProfile(req.user.id, dto);
  }
}