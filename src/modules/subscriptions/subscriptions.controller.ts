import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  UseGuards,
  Req,
  Query,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  ForbiddenException,
} from '@nestjs/common';
import { SubscriptionsService } from './subscriptions.service.js';
import { CreateCheckoutDto } from './dto/create-checkout.dto.js';
import { PaymentWebhookDto } from './dto/payment-webhook.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AccountType, UserRole } from '../../common/enums/identity.enum.js';
import { InvoiceStatus, SubsStatus } from '../../common/enums/subscription.enum.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  private ensureStaff(req: any) {
    if (req.user?.accountType !== AccountType.STAFF) {
      throw new ForbiddenException('Akses khusus staf/admin portal KastaBola.');
    }
  }

  @Get('plans')
  async getPlans() {
    return this.subscriptionsService.getActivePlans();
  }

  @UseGuards(JwtAuthGuard)
  @Post('checkout')
  async createCheckout(@Req() req: any, @Body() dto: CreateCheckoutDto) {
    const customerId = req.user.id;
    return this.subscriptionsService.createCheckout(customerId, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('my-active')
  async getMyActiveSubscription(@Req() req: any, @Query('organizerId') organizerId?: string) {
    const customerId = req.user.id;
    return this.subscriptionsService.getMyActiveSubscription(customerId, organizerId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('my-invoices')
  async getMyInvoices(@Req() req: any) {
    const customerId = req.user.id;
    return this.subscriptionsService.getMyInvoices(customerId);
  }

  // --- ADMIN PORTAL (MANUAL APPROVAL & MONITORING SUMMARY) ---

  @UseGuards(JwtAuthGuard)
  // @Roles(UserRole.SUPER_ADMIN)
  @Get('admin/summary')
  async getAdminSummary(@Req() req: any) {
    this.ensureStaff(req);
    return this.subscriptionsService.getAdminBusinessSummary();
  }

  @Get('admin/invoices')
  // @Roles(UserRole.SUPER_ADMIN)
  getAdminInvoices(@Query('status') status?: InvoiceStatus) {
    return this.subscriptionsService.getAdminInvoices(status);
  }

  @Get('admin/subscriptions')
  // @Roles(UserRole.STAFF)
  getAdminSubscriptions(@Query('status') status?: SubsStatus) {
    return this.subscriptionsService.getAdminSubscriptions(status);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('admin/invoices/:invoiceId/approve')
  // @Roles(UserRole.SUPER_ADMIN)
  async approveInvoice(
    @Req() req: any,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
    @Body() body?: { referenceNote?: string },
  ) {
    this.ensureStaff(req);
    return this.subscriptionsService.approveInvoiceByAdmin(
      invoiceId,
      req.user.id,
      body?.referenceNote,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Patch('admin/invoices/:invoiceId/approve-trial')
  // @Roles(UserRole.SUPER_ADMIN)
  async approveInvoiceAsTrial(
    @Req() req: any,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ) {
    this.ensureStaff(req);
    return this.subscriptionsService.approveInvoiceAsTrial(invoiceId);
  }

  @Patch('admin/invoices/:invoiceId/cancel')
  // @Roles(UserRole.SUPER_ADMIN)
  cancelInvoice(
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
    @CurrentUser('id') adminUserId: string,
    @Body('reason') reason?: string,
  ) {
    return this.subscriptionsService.cancelInvoiceByAdmin(invoiceId, adminUserId, reason);
  }

  // --- WEBHOOK GATEWAY (SIAP DIGUNAKAN SAAT GATEWAY AKTIF) ---

  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  async handleWebhook(@Body() dto: PaymentWebhookDto) {
    return this.subscriptionsService.handlePaymentWebhook(dto);
  }
}
