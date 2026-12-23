import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { NotificationsService } from './notifications.service.js';
import {
  SubscribePushDto,
  UnsubscribePushDto,
} from './dto/push-subscription.dto.js';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('pending-actions')
  @UseGuards(JwtAuthGuard)
  async getPendingActions(@Req() req: any) {
    const customerId: string = req.user.id ?? req.user.sub;
    return this.notificationsService.getPendingActions(customerId);
  }

  @Get('push/vapid-public-key')
  getVapidPublicKey() {
    return this.notificationsService.getVapidPublicKey();
  }

  @Post('push/subscribe')
  @UseGuards(JwtAuthGuard)
  async subscribePush(
    @Req() req: any,
    @Body() dto: SubscribePushDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    const customerId: string = req.user.id ?? req.user.sub;
    return this.notificationsService.subscribePush(customerId, dto, userAgent);
  }

  @Delete('push/unsubscribe')
  @UseGuards(JwtAuthGuard)
  async unsubscribePush(@Req() req: any, @Body() dto: UnsubscribePushDto) {
    const customerId: string = req.user.id ?? req.user.sub;
    return this.notificationsService.unsubscribePush(customerId, dto.endpoint);
  }
}