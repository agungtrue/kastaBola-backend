import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SubscriptionsService } from '../subscriptions.service.js';
import { Event } from '../../organizers/entities/event.entity.js';

@Injectable()
export class ActivePassGuard implements CanActivate {
  constructor(
    private readonly subscriptionsService: SubscriptionsService,
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const userId: string | undefined = req.user?.id ?? req.user?.sub;

    if (!userId) {
      throw new ForbiddenException({
        code: 'SUBSCRIPTION_REQUIRED',
        message: 'Silakan login dan aktifkan paket EO terlebih dahulu.',
      });
    }

    let organizerId: string | undefined =
      req.body?.organizerId ?? req.query?.organizerId;

    const eventId: string | undefined =
      req.params?.eventId ?? req.params?.id;

    if (!organizerId && eventId) {
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          eventId,
        );
      if (isUuid) {
        const event = await this.eventRepository.findOne({
          where: { id: eventId },
          select: {
            id: true,
            organizerId: true,
          },

        });
        organizerId = event?.organizerId ?? undefined;
      }
    }

    const activeSubs = await this.subscriptionsService.getMyActiveSubscription(
      userId,
      organizerId,
    );

    if (!activeSubs) {
      throw new ForbiddenException({
        code: 'SUBSCRIPTION_REQUIRED',
        message:
          'Fitur ini membutuhkan paket langganan atau Match Pass yang aktif.',
      });
    }

    req.activeSubscription = activeSubs;
    return true;
  }
}