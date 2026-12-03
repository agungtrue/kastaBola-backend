import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Event } from '../entities/event.entity.js';
import { isUUID } from 'class-validator';

@Injectable()
export class EventOwnerGuard implements CanActivate {
  constructor(
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const customerId: string | undefined =
      request.user?.id ?? request.user?.sub;

    if (!customerId) {
      throw new UnauthorizedException('Autentikasi diperlukan.');
    }

    const eventId: string | undefined =
      request.params?.eventId || request.params?.id || request.params?.slug

      // console.log({ customerId, eventId, params: request.params })

    if (!eventId) {
      throw new ForbiddenException('Parameter Event ID tidak ditemukan.');
    }

    const identifier: string | undefined =
      request.params?.slug ?? request.params?.eventId ?? request.params?.id;

    if (!identifier) {
      throw new ForbiddenException(
        'Parameter Event (ID atau Slug) tidak ditemukan.',
      );
    }

    const event = await this.eventRepository.findOne({
      where: isUUID(identifier)
        ? [{ id: identifier }, { slug: identifier }]
        : { slug: identifier },
      relations: {
        organizer: true,
      },
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    const isCreator = event.createdById === customerId;
    const isOrganizerOwner = event.organizer?.ownerId === customerId;

    if (!isCreator && !isOrganizerOwner) {
      throw new ForbiddenException(
        'Anda tidak memiliki hak akses untuk mengelola event ini.',
      );
    }

    // Simpan ke request agar controller/service tidak perlu query ulang
    request.event = event;
    return true;
  }
}