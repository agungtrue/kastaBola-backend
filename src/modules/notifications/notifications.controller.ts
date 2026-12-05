import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('pending-actions')
  @UseGuards(JwtAuthGuard)
  async getPendingActions(@Req() req: any) {
    const customerId: string = req.user.id ?? req.user.sub;
    return this.notificationsService.getPendingActions(customerId);
  }
}