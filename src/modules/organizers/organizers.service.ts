import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Organizer } from './entities/organizer.entity.js';
import { Event } from './entities/event.entity.js';
import { Customer } from '../customers/entities/customer.entity.js';
import { CreateOrganizerDto } from './dto/create-organizer.dto.js';
import { CreateEventDto } from './dto/create-event.dto.js';
import { CustomerRole, EventStatus } from '../../common/enums/identity.enum.js';
import { generateSlug } from '../../common/utils/slug.util.js';
import { UpdateEventFinancialsDto } from './dto/update-event-financials.dto.js';
import { UpdateOrganizerDto } from './dto/update-organizer.dto.js';

@Injectable()
export class OrganizersService {
  constructor(
    @InjectRepository(Organizer)
    private readonly organizerRepository: Repository<Organizer>,
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,
  ) {}

  /**
   */
  async createOrganizer(ownerId: string, dto: CreateOrganizerDto) {
    const slug = dto.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');

    const existingSlug = await this.organizerRepository.findOne({ where: { slug } });
    if (existingSlug) {
      throw new ConflictException('Nama komunitas / EO sudah digunakan.');
    }

    const organizer = this.organizerRepository.create({
      ...dto,
      ownerId,
      slug,
      isActive: true,
    });

    const savedOrganizer = await this.organizerRepository.save(organizer);

    // Promote Role Customer ke ORGANIZER jika sebelumnya PLAYER
    await this.customerRepository.update(ownerId, { role: CustomerRole.ORGANIZER });

    return savedOrganizer;
  }

  /**
   */
  async getMyOrganizers(ownerId: string) {
    return await this.organizerRepository.find({
      where: { ownerId, isActive: true },
      relations: {
        events: true,
      },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   */
  async createEvent(organizerId: string, ownerId: string, dto: CreateEventDto) {
    const organizer = await this.organizerRepository.findOne({
      where: { id: organizerId, isActive: true },
    });

    if (!organizer) {
      throw new NotFoundException('Profil Penyelenggara Event tidak ditemukan.');
    }

    if (organizer.ownerId !== ownerId) {
      throw new ForbiddenException('Kamu tidak memiliki hak akses mengelola EO ini.');
    }

    const baseSlug = generateSlug(dto.title);

    // Cek apakah slug atau nama event sudah digunakan oleh event lain
    const existingEvent = await this.eventRepository.findOne({
      where: [{ slug: baseSlug }, { title: dto.title.trim() }],
    });

    if (existingEvent) {
      throw new ConflictException(
        `Nama event "${dto.title.trim()}" sudah digunakan. Silakan gunakan nama lain.`,
      );
    }

    const event = this.eventRepository.create({
      ...dto,
      title: dto.title.trim(),
      organizerId,
      createdById: ownerId,
      filledSlots: 0,
      slug: baseSlug,
    });

    if (event.includeReferee === false) event.refereeFee = 0;
    if (event.includePhotographer === false) event.photographerFee = 0;
    if (event.includeWater === false) event.otherCosts = 0;

    return await this.eventRepository.save(event);
  }

  /**
   */
  async getPublicEvents() {
    return await this.eventRepository.find({
      relations: {
        organizer: true,
      },
      order: { eventDate: 'ASC' },
    });
  }

  async findBySlug(slug: string): Promise<Organizer> {
    const organizer = await this.organizerRepository.findOne({
      where: { slug, isActive: true },
      relations: {
        events: true,
      },
      order: {
        events: {
          eventDate: 'ASC',
        },
      },
    });

    if (!organizer) {
      throw new NotFoundException('Komunitas / Penyelenggara event tidak ditemukan.');
    }

    return organizer;
  }

  /**
   */
  async findById(id: string, ownerId: string): Promise<Organizer> {
    const organizer = await this.organizerRepository.findOne({
      where: { id },
      relations: {
        events: true,
      },
      order: {
        events: {
          eventDate: 'DESC',
        },
      },
    });

    if (!organizer) {
      throw new NotFoundException('Profil Penyelenggara event tidak ditemukan.');
    }

    if (organizer.ownerId !== ownerId) {
      throw new ForbiddenException('Kamu tidak memiliki akses mengelola EO ini.');
    }

    return organizer;
  }

  async updateEventFinancials(eventId: string, userId: string, dto: UpdateEventFinancialsDto) {
    const event = await this.eventRepository.findOne({
      where: { id: eventId },
      relations: {
        organizer: true,
      },
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    const isOwner = event.createdById === userId || event.organizer?.ownerId === userId;
    if (!isOwner) {
      throw new ForbiddenException(
        'Anda tidak memiliki akses untuk mengubah data finansial event ini.',
      );
    }

    if (dto.pitchCost !== undefined) event.pitchCost = dto.pitchCost;
    if (dto.refereeFee !== undefined) event.refereeFee = dto.refereeFee;
    if (dto.photographerFee !== undefined) {
      event.photographerFee = dto.photographerFee;
    }
    if (dto.otherCosts !== undefined) event.otherCosts = dto.otherCosts;

    const saved = await this.eventRepository.save(event);

    return {
      id: saved.id,
      pitchCost: saved.pitchCost,
      refereeFee: saved.refereeFee,
      photographerFee: saved.photographerFee,
      otherCosts: saved.otherCosts,
    };
  }

  async getPublicOrganizers(filters: {
    search?: string;
    region?: string;
    category?: string;
    sortBy?: string;
    page?: number;
    limit?: number;
  }) {
    const safePage = Math.max(1, Math.floor(filters.page || 1));
    const safeLimit = Math.min(50, Math.max(1, Math.floor(filters.limit || 12)));

    const organizers = await this.organizerRepository.find({
      where: { isActive: true },
      relations: {
        events: true,
      },
      order: {
        isVerified: 'DESC',
        createdAt: 'DESC',
      },
    });

    const mapped = organizers.map((org) => {
      const validEvents = (org.events ?? []).filter(
        (evt) => evt.status !== EventStatus.DRAFT && evt.status !== EventStatus.CANCELLED,
      );

      const activeEvents = validEvents
        .filter((evt) => evt.status === EventStatus.PUBLISHED || evt.status === EventStatus.LIVE)
        .sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime());

      const totalParticipants = validEvents.reduce((acc, evt) => acc + (evt.filledSlots ?? 0), 0);

      // Hitung venue terbanyak & ekstrak kota dari address event
      const venueFreq = new Map<string, number>();
      let detectedCity = '';

      for (const evt of validEvents) {
        if (evt.venueName) {
          venueFreq.set(evt.venueName, (venueFreq.get(evt.venueName) ?? 0) + 1);
        }
        if (!detectedCity && evt.address) {
          const parts = evt.address
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          if (parts.length > 0) {
            detectedCity = parts[parts.length - 1];
          }
        }
      }

      let primaryVenue = 'Multi-Venue';
      let maxVenueCount = 0;
      for (const [venue, count] of venueFreq.entries()) {
        if (count > maxVenueCount) {
          maxVenueCount = count;
          primaryVenue = venue;
        }
      }

      const specialties = Array.from(new Set(validEvents.map((evt) => evt.eventType)));

      const code = org.name
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 3)
        .toUpperCase()
        .padEnd(3, 'X');

      const nextEvent = activeEvents[0] ?? null;

      return {
        id: org.id,
        slug: org.slug,
        name: org.name,
        code,
        logoUrl: org.logoUrl ?? null,
        tagline:
          org.description?.trim() ||
          `Penyelenggara resmi pertandingan & komunitas sepak bola di ${detectedCity || primaryVenue}.`,
        city: detectedCity || primaryVenue,
        primaryVenue,
        isVerified: Boolean(org.isVerified),
        totalEvents: validEvents.length,
        activeEventsCount: activeEvents.length,
        totalParticipants,
        rating: org.isVerified ? 4.9 : 4.7,
        specialties: specialties.length > 0 ? specialties : ['OPEN_MATCH', 'FEO_MATCH'],
        nextEventTitle: nextEvent ? nextEvent.title : null,
        nextEventDate: nextEvent ? new Date(nextEvent.eventDate).toISOString() : null,
      };
    });

    // Filtering
    let filtered = mapped;

    if (filters.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      filtered = filtered.filter(
        (eo) =>
          eo.name.toLowerCase().includes(q) ||
          eo.code.toLowerCase().includes(q) ||
          eo.city.toLowerCase().includes(q) ||
          eo.primaryVenue.toLowerCase().includes(q) ||
          eo.tagline.toLowerCase().includes(q),
      );
    }

    if (filters.region && filters.region !== 'Semua Region') {
      const reg = filters.region.trim().toLowerCase();
      filtered = filtered.filter(
        (eo) => eo.city.toLowerCase().includes(reg) || eo.primaryVenue.toLowerCase().includes(reg),
      );
    }

    if (filters.category && filters.category !== 'ALL') {
      if (filters.category === 'HAS_ACTIVE_EVENT') {
        filtered = filtered.filter((eo) => eo.activeEventsCount > 0);
      } else if (filters.category === 'VERIFIED') {
        filtered = filtered.filter((eo) => eo.isVerified);
      } else if (filters.category === 'FEO_SPECIALIST') {
        filtered = filtered.filter(
          (eo) =>
            eo.specialties.includes('FEO_MATCH' as any) ||
            eo.specialties.includes('MINI_LEAGUE' as any),
        );
      } else if (filters.category === 'OPEN_PLAY') {
        filtered = filtered.filter((eo) => eo.specialties.includes('OPEN_MATCH' as any));
      }
    }

    // Sorting
    const sortBy = filters.sortBy || 'MOST_EVENTS';
    filtered.sort((a, b) => {
      if (sortBy === 'MOST_EVENTS') {
        if (b.totalEvents !== a.totalEvents) return b.totalEvents - a.totalEvents;
        return b.activeEventsCount - a.activeEventsCount;
      }
      if (sortBy === 'ACTIVE_FIRST') {
        if (b.activeEventsCount !== a.activeEventsCount) {
          return b.activeEventsCount - a.activeEventsCount;
        }
        return b.totalEvents - a.totalEvents;
      }
      if (sortBy === 'MOST_PARTICIPANTS') {
        return b.totalParticipants - a.totalParticipants;
      }
      return a.name.localeCompare(b.name);
    });

    // Global Summary (disisipkan ke dalam meta agar lolos Global Response Interceptor)
    const summary = {
      totalEo: filtered.length,
      activeEvents: filtered.reduce((acc, eo) => acc + eo.activeEventsCount, 0),
      totalHosted: filtered.reduce((acc, eo) => acc + eo.totalEvents, 0),
    };

    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / safeLimit));
    const startIndex = (safePage - 1) * safeLimit;
    const items = filtered.slice(startIndex, startIndex + safeLimit);

    return {
      items,
      meta: {
        page: safePage,
        limit: safeLimit,
        totalItems,
        totalPages,
        hasNextPage: safePage < totalPages,
        summary,
      },
      summary,
    };
  }

  async updateOrganizer(id: string, userId: string, dto: UpdateOrganizerDto): Promise<Organizer> {
    const organizer = await this.organizerRepository.findOne({
      where: { id },
      relations: { events: true },
    });

    if (!organizer) {
      throw new NotFoundException('Profil Penyelenggara event tidak ditemukan.');
    }

    if (organizer.ownerId !== userId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_NOT_EVENT_OWNER',
        message: 'Kamu tidak memiliki hak akses mengubah profil EO ini.',
      });
    }

    if (dto.slug !== undefined) {
      const cleanSlug = dto.slug
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/(^-|-$)+/g, '');

      if (!cleanSlug) {
        throw new ConflictException('Slug URL tidak valid.');
      }

      if (cleanSlug !== organizer.slug) {
        const existingSlug = await this.organizerRepository.findOne({
          where: { slug: cleanSlug },
        });
        if (existingSlug && existingSlug.id !== organizer.id) {
          throw new ConflictException('Slug URL sudah digunakan oleh EO lain.');
        }
        organizer.slug = cleanSlug;
      }
    }

    if (dto.name !== undefined) organizer.name = dto.name.trim();
    if (dto.logoUrl !== undefined) organizer.logoUrl = dto.logoUrl;
    if (dto.bannerUrl !== undefined) (organizer as any).bannerUrl = dto.bannerUrl;
    if (dto.description !== undefined) organizer.description = dto.description;
    if (dto.bankAccountInfo !== undefined) {
      (organizer as any).bankAccountInfo = dto.bankAccountInfo;
    }
    if (dto.isActive !== undefined) organizer.isActive = dto.isActive;

    return await this.organizerRepository.save(organizer);
  }
}
