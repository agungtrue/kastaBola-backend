import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, ILike, Repository } from 'typeorm';
import { Customer } from '../customers/entities/customer.entity.js';
import { Team } from '../teams/entities/team.entity.js';
import { Event } from '../organizers/entities/event.entity.js';
import { Organizer } from '../organizers/entities/organizer.entity.js';
import { PaginatedResponse } from '../../common/dto/pagination-query.dto.js';
import { EventStatus } from '../../common/enums/identity.enum.js';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(Team)
    private readonly teamRepo: Repository<Team>,
    @InjectRepository(Event)
    private readonly eventRepo: Repository<Event>,
    @InjectRepository(Organizer)
    private readonly organizerRepo: Repository<Organizer>,
  ) {}

  async getCustomers(params: {
    page: number;
    limit: number;
    status?: 'ACTIVE' | 'INACTIVE';
    search?: string;
  }): Promise<PaginatedResponse<Customer>> {
    const { page, limit, status, search } = params;
    const keyword = search?.trim();
    const isActive = status === 'ACTIVE' ? true : status === 'INACTIVE' ? false : undefined;

    const baseWhere: FindOptionsWhere<Customer> = isActive !== undefined ? { isActive } : {};

    const where = keyword
      ? [
          { ...baseWhere, fullName: ILike(`%${keyword}%`) },
          { ...baseWhere, email: ILike(`%${keyword}%`) },
          { ...baseWhere, phone: ILike(`%${keyword}%`) },
          { ...baseWhere, email: ILike(`%${keyword}%`) },
          { ...baseWhere, nickname: ILike(`%${keyword}%`) },
        ]
      : baseWhere;

    const [data, total] = await this.customerRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getTeams(params: {
    page: number;
    limit: number;
    search?: string;
  }): Promise<PaginatedResponse<Team>> {
    const { page, limit, search } = params;
    const keyword = search?.trim();

    const where = keyword
      ? [
          { name: ILike(`%${keyword}%`) },
          { publicSlug: ILike(`%${keyword}%`) },
          { shortCode: ILike(`%${keyword}%`) },
        ]
      : {};

    const [data, total] = await this.teamRepo.findAndCount({
      where,
      relations: {
        createdBy: true,
        owner: true,
      },
      select: {
        id: true,
        name: true,
        shortCode: true,
        publicSlug: true,
        logoUrl: true,
        homeground: true,
        eloRating: true,
        teamType: true,
        isVerified: true,
        createdAt: true,
        createdBy: {
          id: true,
          nickname: true,
          email: true,
        },
        owner: {
          id: true,
          nickname: true,
          email: true,
        },
      },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getEvents(params: {
    page: number;
    limit: number;
    search?: string;
    status?: EventStatus;
  }): Promise<PaginatedResponse<Event>> {
    const { page, limit, search, status } = params;
    const keyword = search?.trim();

    const baseWhere: FindOptionsWhere<Event> = status ? { status } : {};

    const where = keyword
      ? [
          { ...baseWhere, title: ILike(`%${keyword}%`) },
          { ...baseWhere, slug: ILike(`%${keyword}%`) },
          { ...baseWhere, venueName: ILike(`%${keyword}%`) },
        ]
      : baseWhere;

    const [data, total] = await this.eventRepo.findAndCount({
      where,
      relations: {
        organizer: true,
        createdBy: true,
      },
      select: {
        id: true,
        title: true,
        slug: true,
        bannerUrl: true,
        eventType: true,
        sportType: true,
        status: true,
        venueName: true,
        eventDate: true,
        gameFormat: true,
        pricePerSlot: true,
        pricePerTeam: true,
        maxSlots: true,
        filledSlots: true,
        isPremiumUnlocked: true,
        createdAt: true,
        organizer: {
          id: true,
          name: true,
        },
        createdBy: {
          id: true,
          nickname: true,
          email: true,
        },
      },
      order: { eventDate: 'DESC', createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getOrganizers(params: {
    page: number;
    limit: number;
    search?: string;
    status?: 'ACTIVE' | 'INACTIVE';
  }): Promise<PaginatedResponse<Organizer>> {
    const { page, limit, search, status } = params;
    const keyword = search?.trim();

    const isActive = status === 'ACTIVE' ? true : status === 'INACTIVE' ? false : undefined;

    const baseWhere: FindOptionsWhere<Organizer> = isActive !== undefined ? { isActive } : {};

    const where = keyword
      ? [
          { ...baseWhere, name: ILike(`%${keyword}%`) },
          { ...baseWhere, slug: ILike(`%${keyword}%`) },
        ]
      : baseWhere;

    const [data, total] = await this.organizerRepo.findAndCount({
      where,
      relations: {
        owner: true,
      },
      select: {
        id: true,
        ownerId: true,
        name: true,
        slug: true,
        logoUrl: true,
        isVerified: true,
        isActive: true,
        bankAccountInfo: true,
        createdAt: true,
        owner: {
          id: true,
          nickname: true,
          email: true,
        },
      },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }
}
