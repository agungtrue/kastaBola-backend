import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { Event } from './entities/event.entity.js';
import { EventRegistration, RegistrationStatus } from './entities/event-registration.entity.js';
import { Player } from '../players/entities/player.entity.js';
import { Customer } from '../customers/entities/customer.entity.js';
import {
  EventStatus,
  EventType,
  MatchStatus,
  ScheduleStatus,
  SportType,
  TeamPlayerRole,
} from '../../common/enums/identity.enum.js';
import { TeamRepresentativeGuard } from '../teams/guards/team-representative.guard.js';
import {
  ApplyEventDto,
  UpdateEventDto,
  UpdateRegistrationStatusDto,
} from './dto/event-management.dto.js';
import { ManualAddParticipantDto } from './dto/manual-add-participant.dto.js';
import { isUUID } from 'class-validator';
import { Team, TeamType } from '../teams/entities/team.entity.js';
import { TeamsService } from '../teams/teams.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { CreateSparingDto, SparingCreationMode } from './dto/create-sparing.dto.js';
import { Match } from '../matches/entities/match.entity.js';
import { TeamPlayer } from '../players/entities/team_players.entity.js';
import { NotificationsService } from '../notifications/notifications.service.js';

@Injectable()
export class EventRegistrationsService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
    @InjectRepository(EventRegistration)
    private readonly registrationRepository: Repository<EventRegistration>,
    @InjectRepository(Player)
    private readonly playerRepository: Repository<Player>,
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,
    private readonly teamRepGuard: TeamRepresentativeGuard,
    private readonly teamsService: TeamsService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // private isTeamBasedEvent(eventType: EventType): boolean {
  //   return eventType === EventType.FEO_MATCH || eventType === EventType.MINI_LEAGUE;
  // }

  private isTeamBasedEvent(eventType: EventType): boolean {
    return (
      eventType === EventType.FEO_MATCH ||
      eventType === EventType.MINI_LEAGUE ||
      eventType === EventType.TROFEO ||
      eventType === EventType.SPARING
    );
  }

  // Helper private di EventRegistrationsService:
  private async ensureSparingMatchCreated(manager: EntityManager, lockedEvent: Event) {
    if (lockedEvent.eventType !== EventType.SPARING || lockedEvent.filledSlots < 2) {
      return;
    }

    const existingMatchCount = await manager.count(Match, {
      where: { eventId: lockedEvent.id },
    });
    if (existingMatchCount > 0) return;

    const confirmedRegs = await manager.find(EventRegistration, {
      where: {
        eventId: lockedEvent.id,
        status: RegistrationStatus.CONFIRMED,
      },
      relations: {
        team: true,
      },
      order: { createdAt: 'ASC' },
    });

    if (confirmedRegs.length < 2) return;

    const homeTeam = confirmedRegs[0].team;
    const awayTeam = confirmedRegs[1].team;
    const homeTeamId = confirmedRegs[0].teamId;
    const awayTeamId = confirmedRegs[1].teamId;
    if (!homeTeamId || !awayTeamId) return;

    // Perbarui judul event dari "... vs CHALLENGER" menjadi nama tim lawan sebenarnya
    if (awayTeam?.name) {
      if (/challenger/i.test(lockedEvent.title)) {
        lockedEvent.title = lockedEvent.title
          .replace(/challenger/i, awayTeam.name.toUpperCase())
          .slice(0, 150);
      } else if (homeTeam?.name) {
        lockedEvent.title =
          `SPARING: ${homeTeam.name.toUpperCase()} VS ${awayTeam.name.toUpperCase()}`.slice(0, 150);
      }
    }

    const kickoffWib = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta',
    }).format(new Date(lockedEvent.eventDate));

    await manager.save(
      Match,
      manager.create(Match, {
        eventId: lockedEvent.id,
        matchNumber: 1,
        roundNumber: 1,
        roundLabel: 'SPARING MATCH',
        kickoffTime: kickoffWib,
        startTime: kickoffWib,
        matchDuration: lockedEvent.defaultMatchDuration ?? lockedEvent.durationMinutes ?? 120,
        bufferDuration: 0,
        venueName: lockedEvent.venueName,
        pitchName: lockedEvent.pitchName ?? 'Lapangan Utama',
        homeTeamId,
        awayTeamId,
        homeScore: 0,
        awayScore: 0,
        status: MatchStatus.SCHEDULED,
        isVerifiedStats: Boolean(lockedEvent.isPremiumUnlocked),
      }),
    );

    lockedEvent.scheduleStatus = ScheduleStatus.PUBLISHED;
    await manager.save(Event, lockedEvent);
  }

  /**
   * 1. APPLY TO EVENT (Open Play Individu maupun FEO / Mini League Per Tim)
   */
  async applyToEvent(
    eventId: string,
    customerId: string,
    dto: ApplyEventDto,
  ): Promise<EventRegistration> {
    const eventPreview = await this.eventRepository.findOne({
      where: { id: eventId },
    });

    if (!eventPreview) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    if (eventPreview.isRegistrationLocked) {
      throw new BadRequestException(
        'Pendaftaran untuk event ini sedang ditutup oleh penyelenggara.',
      );
    }

    const isTeamEvent = this.isTeamBasedEvent(eventPreview.eventType);

    // Validasi awal sebelum masuk transaksi DB
    let resolvedPlayerId: string | null = null;
    let resolvedTeamId: string | null = null;
    let applicantName = 'Peserta';

    if (isTeamEvent) {
      if (!dto.teamId) {
        throw new BadRequestException(
          'Pilih tim yang akan didaftarkan untuk event FEO / Turnamen.',
        );
      }
      // Validasi: team.createdById === customerId ATAU role CAPTAIN / MANAGER aktif
      const team = await this.teamRepGuard.verifyTeamRepresentative(customerId, dto.teamId);
      resolvedTeamId = team.id;
      applicantName = team.name;
    } else {
      // OPEN_MATCH: pastikan customer memiliki profil Player global
      let player = await this.playerRepository.findOne({
        where: { customerId },
      });

      if (!player) {
        const customer = await this.customerRepository.findOne({
          where: { id: customerId },
        });
        if (!customer) {
          throw new NotFoundException('Akun pengguna tidak ditemukan.');
        }

        player = this.playerRepository.create({
          customerId: customer.id,
          fullName: customer.fullName,
          nickname: customer.nickname ?? customer.fullName.split(' ')[0],
          position: customer.preferredPosition ?? undefined,
          dominantFoot: customer.dominantFoot ?? undefined,
          avatarUrl: customer.avatarUrl,
        });
        player = await this.playerRepository.save(player);
      }

      resolvedPlayerId = player.id;
      applicantName = player.nickname || player.fullName || 'Pemain';
    }

    const { savedRegistration, targetEvent, initialStatus } = await this.dataSource.transaction(
      async (manager) => {
        // Kunci baris event agar perhitungan filledSlots bebas race-condition
        const lockedEvent = await manager.findOne(Event, {
          where: { id: eventId },
          lock: { mode: 'pessimistic_write' },
        });

        if (!lockedEvent) {
          throw new NotFoundException('Event tidak ditemukan.');
        }

        if (lockedEvent.status !== EventStatus.PUBLISHED) {
          throw new BadRequestException(
            'Pendaftaran untuk event ini sudah ditutup atau belum dipublikasikan.',
          );
        }

        if (lockedEvent.filledSlots >= lockedEvent.maxSlots) {
          throw new ConflictException('Kuota slot event ini sudah penuh.');
        }

        // Cek duplikasi pendaftaran aktif
        const existingReg = await manager.findOne(EventRegistration, {
          where: isTeamEvent
            ? {
                eventId,
                teamId: resolvedTeamId!,
                status: In([RegistrationStatus.PENDING, RegistrationStatus.CONFIRMED]),
              }
            : {
                eventId,
                playerId: resolvedPlayerId!,
                status: In([RegistrationStatus.PENDING, RegistrationStatus.CONFIRMED]),
              },
        });

        if (existingReg) {
          throw new ConflictException(
            isTeamEvent
              ? 'Tim ini sudah terdaftar pada event tersebut.'
              : 'Kamu sudah terdaftar pada event ini.',
          );
        }

        const amountDue = isTeamEvent ? lockedEvent.pricePerTeam : lockedEvent.pricePerSlot;

        // Jika event gratis (HTM 0), langsung CONFIRMED & kunci slot
        const status = amountDue <= 0 ? RegistrationStatus.CONFIRMED : RegistrationStatus.PENDING;

        const registration = manager.create(EventRegistration, {
          eventId: lockedEvent.id,
          registeredById: customerId,
          playerId: resolvedPlayerId,
          teamId: resolvedTeamId,
          status,
          amountDue,
          paymentProofUrl: dto.paymentProofUrl ?? null,
          notes: dto.notes ?? null,
        });

        const saved = await manager.save(EventRegistration, registration);

        if (status === RegistrationStatus.CONFIRMED) {
          lockedEvent.filledSlots += 1;
          await manager.save(Event, lockedEvent);
        }

        return {
          savedRegistration: saved,
          targetEvent: lockedEvent,
          initialStatus: status,
        };
      },
    );

    // Kirim push notif ke pembuat event setelah transaksi commit
    // (hindari notif ke diri sendiri jika pembuat event daftar di event-nya sendiri)
    const eventOwnerId = targetEvent.createdById;
    if (eventOwnerId && eventOwnerId !== customerId) {
      const isPending = initialStatus === RegistrationStatus.PENDING;
      const eventLabel = isTeamEvent ? 'Event' : 'Open List';

      void this.notificationsService.sendPushToCustomer(eventOwnerId, {
        title: isPending
          ? `Pendaftar Baru (${eventLabel})`
          : `Peserta Terkonfirmasi (${eventLabel})`,
        body: isPending
          ? `${applicantName} mendaftar ke ${targetEvent.title} dan menunggu ACC.`
          : `${applicantName} bergabung ke ${targetEvent.title}.`,
        url: targetEvent.slug ? `/e/${targetEvent.slug}/manage` : '/',
        tag: `event-reg-${savedRegistration.id}`,
        data: {
          type: isPending ? 'EVENT_REGISTRATION_PENDING' : 'EVENT_REGISTRATION_CONFIRMED',
          registrationId: savedRegistration.id,
          eventId: targetEvent.id,
          eventSlug: targetEvent.slug ?? null,
        },
      });
    }

    return savedRegistration;
  }

  /**
   * 2. OWNER MANAGEMENT: DAFTAR PENDAFTAR & FINANCIAL MATRIX ENGINE
   */
  async getEventOwnerOverview(slugOrId: string) {
    const event = await this.eventRepository.findOne({
      where: isUUID(slugOrId) ? { id: slugOrId } : { slug: slugOrId },
      relations: {
        organizer: true,
      },
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    const registrations = await this.registrationRepository.find({
      where: { eventId: event.id },
      relations: {
        player: true,
        team: {
          teamPlayers: {
            player: {
              customer: true,
            },
          },
        },
        registeredBy: true,
      },
      order: { createdAt: 'ASC' },
    });

    const confirmedCount = registrations.filter(
      (r) => r.status === RegistrationStatus.CONFIRMED,
    ).length;
    const pendingCount = registrations.filter(
      (r) => r.status === RegistrationStatus.PENDING,
    ).length;

    const unitPrice = this.isTeamBasedEvent(event.eventType)
      ? event.pricePerTeam
      : event.pricePerSlot;

    const realizedRevenue = registrations
      .filter((r) => r.status === RegistrationStatus.CONFIRMED)
      .reduce((sum, r) => sum + (r.amountDue || unitPrice), 0);

    const projectedMaxRevenue = event.maxSlots * unitPrice;

    const effectiveRefereeFee = event.includeReferee ? event.refereeFee || 0 : 0;
    const effectivePhotographerFee = event.includePhotographer ? event.photographerFee || 0 : 0;
    const effectiveOtherCosts = event.includeWater ? event.otherCosts || 0 : 0;

    const totalOperationalCost =
      (event.pitchCost || 0) + effectiveRefereeFee + effectivePhotographerFee + effectiveOtherCosts;

    return {
      event: {
        ...event,
        refereeFee: effectiveRefereeFee,
        photographerFee: effectivePhotographerFee,
        otherCosts: effectiveOtherCosts,
        registrations,
      },
      summary: {
        confirmedCount,
        pendingCount,
        availableSlots: Math.max(event.maxSlots - event.filledSlots, 0),
        maxSlots: event.maxSlots,
      },
      financialMatrix: {
        unitPrice,
        realizedRevenue,
        projectedMaxRevenue,
        totalOperationalCost,
        realizedNetProfit: realizedRevenue - totalOperationalCost,
        projectedMaxNetProfit: projectedMaxRevenue - totalOperationalCost,
      },
    };
  }

  /**
   * 3. OWNER MANAGEMENT: APPROVE / REJECT / CANCEL PENDAFTARAN
   */
  async updateRegistrationStatus(
    eventId: string,
    registrationId: string,
    dto: UpdateRegistrationStatusDto,
  ): Promise<EventRegistration> {
    return this.dataSource.transaction(async (manager) => {
      const lockedEvent = await manager.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!lockedEvent) {
        throw new NotFoundException('Event tidak ditemukan.');
      }

      const registration = await manager.findOne(EventRegistration, {
        where: { id: registrationId, eventId },
        relations: {
          player: true,
          team: true,
        },
      });

      if (!registration) {
        throw new NotFoundException('Data pendaftaran tidak ditemukan.');
      }

      const prevStatus = registration.status;
      const nextStatus = dto.status;

      if (prevStatus === nextStatus) {
        return registration;
      }

      // Transisi menuju CONFIRMED -> tambah filledSlots
      if (
        prevStatus !== RegistrationStatus.CONFIRMED &&
        nextStatus === RegistrationStatus.CONFIRMED
      ) {
        if (lockedEvent.filledSlots >= lockedEvent.maxSlots) {
          throw new ConflictException(
            'Slot event sudah penuh. Tidak dapat mengonfirmasi pendaftar tambahan.',
          );
        }
        lockedEvent.filledSlots += 1;
        await manager.save(Event, lockedEvent);
      }

      // Transisi keluar dari CONFIRMED (ke REJECTED / CANCELLED / PENDING) -> kembalikan slot
      if (
        prevStatus === RegistrationStatus.CONFIRMED &&
        nextStatus !== RegistrationStatus.CONFIRMED
      ) {
        lockedEvent.filledSlots = Math.max(lockedEvent.filledSlots - 1, 0);
        await manager.save(Event, lockedEvent);
      }

      registration.status = nextStatus;
      if (dto.notes !== undefined) {
        registration.notes = dto.notes;
      }

      const newRegis = await manager.save(EventRegistration, registration);
      await this.ensureSparingMatchCreated(manager, lockedEvent);

      return newRegis;
    });
  }

  async toggleRegistrationLock(eventId: string, isRegistrationLocked: boolean) {
    const event = await this.eventRepository.findOne({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    event.isRegistrationLocked = isRegistrationLocked;
    await this.eventRepository.save(event);
  }

  async cancelEvent(eventId: string, reason?: string) {
    const event = await this.eventRepository.findOne({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    if (event.status !== EventStatus.DRAFT && event.status !== EventStatus.PUBLISHED) {
      throw new BadRequestException(
        'Event yang sudah berlangsung, selesai, atau dibatalkan tidak dapat dibatalkan lagi.',
      );
    }

    const suffix = Date.now();
    event.title = `${event.title} (Cancelled)`;
    event.slug = `${event.slug}-cancelled-${suffix}`;
    event.status = EventStatus.CANCELLED;
    event.isRegistrationLocked = true;

    await this.eventRepository.save(event);
  }

  async approveRegistration(eventId: string, registrationId: string) {
    const { formatted, notifyPayload } = await this.dataSource.transaction(async (manager) => {
      // Kunci baris event agar increment filledSlots aman dari race condition
      const lockedEvent = await manager.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!lockedEvent) {
        throw new NotFoundException('Event tidak ditemukan.');
      }

      const registration = await manager.findOne(EventRegistration, {
        where: { id: registrationId, eventId },
        relations: {
          team: true,
          player: true,
          registeredBy: true,
        },
      });

      if (!registration) {
        throw new NotFoundException('Data pendaftaran tidak ditemukan.');
      }

      // Jika sudah CONFIRMED sebelumnya, langsung kembalikan data terformat tanpa kirim notif ulang
      if (registration.status === RegistrationStatus.CONFIRMED) {
        return {
          formatted: this.formatRegistrationItem(registration),
          notifyPayload: null,
        };
      }

      if (lockedEvent.filledSlots >= lockedEvent.maxSlots) {
        throw new ConflictException('Kuota slot event sudah penuh. Tidak dapat melakukan approve.');
      }

      // Tambah slot terisi & ubah status pendaftaran menjadi CONFIRMED
      lockedEvent.filledSlots += 1;
      await manager.save(Event, lockedEvent);

      registration.status = RegistrationStatus.CONFIRMED;
      const saved = await manager.save(EventRegistration, registration);

      if (lockedEvent.eventType !== EventType.OPEN_MATCH) {
        await this.ensureSparingMatchCreated(manager, lockedEvent);
      }

      const isOpenMatch = lockedEvent.eventType === EventType.OPEN_MATCH;
      const recipientCustomerId = saved.registeredById;

      return {
        formatted: this.formatRegistrationItem(saved),
        notifyPayload: recipientCustomerId
          ? {
              customerId: recipientCustomerId,
              title: isOpenMatch
                ? 'Pendaftaran Open List Disetujui!'
                : 'Pendaftaran Event Disetujui!',
              body: isOpenMatch
                ? `Kamu resmi masuk daftar peserta ${lockedEvent.title}.`
                : `Tim ${saved.team?.name ?? 'Kamu'} resmi terdaftar di ${lockedEvent.title}.`,
              url: lockedEvent.slug ? `/e/${lockedEvent.slug}` : '/',
              tag: `event-reg-approved-${saved.id}`,
              data: {
                type: 'EVENT_REGISTRATION_CONFIRMED',
                registrationId: saved.id,
                eventId: lockedEvent.id,
                eventSlug: lockedEvent.slug ?? null,
              },
            }
          : null,
      };
    });

    // Kirim push notif setelah transaksi commit
    if (notifyPayload) {
      const { customerId, ...payload } = notifyPayload;
      void this.notificationsService.sendPushToCustomer(customerId, payload);
    }

    return formatted;
  }

  async rejectRegistration(eventId: string, registrationId: string) {
    return this.dataSource.transaction(async (manager) => {
      // Kunci baris event agar decrement filledSlots (jika sebelumnya CONFIRMED) aman dari race condition
      const lockedEvent = await manager.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!lockedEvent) {
        throw new NotFoundException('Event tidak ditemukan.');
      }

      const registration = await manager.findOne(EventRegistration, {
        where: { id: registrationId, eventId },
        relations: {
          team: true,
          player: true,
          registeredBy: true,
        },
      });

      if (!registration) {
        throw new NotFoundException('Data pendaftaran tidak ditemukan.');
      }

      // Idempotent: jika sudah REJECTED sebelumnya, langsung kembalikan data terformat
      if (registration.status === RegistrationStatus.REJECTED) {
        return this.formatRegistrationItem(registration);
      }

      // Jika sebelumnya sudah CONFIRMED, kembalikan kuota slot event
      if (registration.status === RegistrationStatus.CONFIRMED && lockedEvent.filledSlots > 0) {
        lockedEvent.filledSlots -= 1;
        await manager.save(Event, lockedEvent);
      }

      registration.status = RegistrationStatus.REJECTED;
      const saved = await manager.save(EventRegistration, registration);

      return this.formatRegistrationItem(saved);
    });
  }

  private formatRegistrationItem(reg: EventRegistration) {
    return {
      id: reg.id,
      bookingCode: `KB-${reg.id.slice(0, 6).toUpperCase()}`,
      status: reg.status,
      teamId: reg.teamId,
      teamName: reg.team?.name ?? reg.player?.fullName ?? reg.registeredBy?.fullName ?? 'Peserta',
      logoUrl: reg.team?.logoUrl ?? reg.player?.avatarUrl ?? null,
      captainName: reg.registeredBy?.fullName ?? reg.player?.fullName ?? 'Kapten',
      contactPhone: reg.team?.captainPhone ?? reg.registeredBy?.phone ?? '-',
      registeredAt: reg.createdAt.toISOString(),
      confirmedAt: reg.status === RegistrationStatus.CONFIRMED ? reg.updatedAt.toISOString() : null,
      paidAmount: reg.amountDue ?? 0,
      isCustom: !reg.teamId && !reg.playerId,
      notes: reg.notes ?? null,
      paymentProofUrl: reg.paymentProofUrl ?? null,
    };
  }

  /**
   * 4. OWNER MANAGEMENT: UPDATE DETAIL, BANNER, REGION, STATUS & BIAYA EVENT
   */
  async updateEventByOwner(eventId: string, dto: UpdateEventDto, userId?: string): Promise<Event> {
    const event = await this.eventRepository.findOne({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    // Cek apakah request mencoba mengubah field biaya OPEX (fitur Premium Event)
    const touchesOpexFields =
      dto.pitchCost !== undefined ||
      dto.refereeFee !== undefined ||
      dto.photographerFee !== undefined ||
      dto.otherCosts !== undefined;

    if (touchesOpexFields) {
      const ownerUserId = userId ?? event.createdById;
      const activeSubs = await this.subscriptionsService.getMyActiveSubscription(
        ownerUserId,
        event.organizerId ?? undefined,
      );

      if (!activeSubs) {
        throw new ForbiddenException({
          code: 'SUBSCRIPTION_REQUIRED',
          message: 'Pengaturan biaya operasional (OPEX) hanya tersedia pada paket Premium Event.',
        });
      }
    }

    if (dto.maxSlots !== undefined && dto.maxSlots < event.filledSlots) {
      throw new BadRequestException(
        `Maksimal slot (${dto.maxSlots}) tidak boleh lebih kecil dari jumlah slot yang sudah terisi (${event.filledSlots}).`,
      );
    }

    Object.assign(event, {
      ...dto,
      eventDate: dto.eventDate ? new Date(dto.eventDate) : event.eventDate,
    });

    return this.eventRepository.save(event);
  }

  /**
   * FASE 1.1: GET LATEST PUBLIC EVENT DETAIL BY SLUG OR UUID
   */
  async getPublicEventDetail(slugOrId: string) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slugOrId);

    const event = await this.eventRepository.findOne({
      where: isUuid ? { id: slugOrId } : { slug: slugOrId },
      relations: {
        organizer: {
          owner: true,
        },
      },
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    const isSparingEvent = event.eventType === 'SPARING';
    let confirmedRegistrations: any[] = [];

    if (event.showParticipants || isSparingEvent) {
      confirmedRegistrations = await this.registrationRepository.find({
        where: {
          eventId: event.id,
          status: RegistrationStatus.CONFIRMED,
        },
        relations: {
          player: true,
          team: true,
        },
        order: { createdAt: 'ASC' },
      });
    }

    const ownerPlayer = event.organizer?.owner ?? null;

    return {
      id: event.id,
      title: event.title,
      slug: event.slug,
      eventType: event.eventType,
      status: event.status,
      bannerUrl: event.bannerUrl,
      regionId: event.regionId,
      venueName: event.venueName,
      pitchName: event.pitchName,
      address: event.address,
      eventDate: event.eventDate,
      durationMinutes: event.durationMinutes,
      gameFormat: event.gameFormat,
      includeReferee: event.includeReferee,
      includePhotographer: event.includePhotographer,
      includeWater: event.includeWater,
      includeBibs: event.includeBibs,
      includeFirstAid: event.includeFirstAid,
      includeLaundry: event.includeLaundry,
      additionalFacilities: event.additionalFacilities,
      matchRules: event.matchRules,
      isRegistrationLocked: event.isRegistrationLocked,
      isPremiumUnlocked: event.isPremiumUnlocked,
      pricePerSlot: event.pricePerSlot,
      pricePerTeam: event.pricePerTeam,
      maxSlots: event.maxSlots,
      filledSlots: event.filledSlots,
      registeredTeams: [],
      organizer: event.organizer
        ? {
            id: event.organizer.id,
            name: event.organizer.name,
            slug: event.organizer.slug,
            logoUrl: event.organizer.logoUrl,
            verified: event.organizer.isVerified,
            isVerified: event.organizer.isVerified,
            phone: ownerPlayer?.phone ?? null,
            bankAccountInfo: event.organizer.bankAccountInfo ?? null,
          }
        : null,
      hostPlayer:
        isSparingEvent && ownerPlayer
          ? {
              id: ownerPlayer.id,
              fullName: ownerPlayer.fullName,
              nickname: ownerPlayer.nickname,
              avatarUrl: ownerPlayer.avatarUrl,
              isVerified: Boolean(ownerPlayer.isVerified),
            }
          : null,
      confirmedParticipants: confirmedRegistrations.map((reg) => ({
        id: reg.id,
        registeredAt: reg.createdAt,
        team: reg.team
          ? {
              id: reg.team.id,
              name: reg.team.name,
              shortCode: reg.team.shortCode,
              logoUrl: reg.team.logoUrl,
              slug: reg.team.publicSlug,
              isVerified: Boolean(reg.team.isVerified),
            }
          : null,
        player: reg.player
          ? {
              id: reg.player.id,
              fullName: reg.player.fullName,
              nickname: reg.player.nickname,
              position: reg.player.position,
              avatarUrl: reg.player.avatarUrl,
              isVerified: Boolean(reg.player.isVerified),
            }
          : null,
      })),
    };
  }

  /**
   * CEK STATUS REGISTRASI USER PADA EVENT TERTENTU
   */
  async getMyEventRegistration(eventId: string, customerId: string) {
    return await this.registrationRepository.findOne({
      where: {
        eventId,
        registeredById: customerId,
        status: In([RegistrationStatus.PENDING, RegistrationStatus.CONFIRMED]),
      },
      relations: {
        team: true,
        player: true,
      },
      order: { createdAt: 'DESC' },
    });
  }

  async addManualParticipant(eventId: string, eoCustomerId: string, dto: ManualAddParticipantDto) {
    return this.dataSource.transaction(async (manager) => {
      const lockedEvent = await manager.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!lockedEvent) {
        throw new NotFoundException('Event tidak ditemukan.');
      }

      if (lockedEvent.filledSlots >= lockedEvent.maxSlots) {
        throw new ConflictException('Kuota slot event sudah penuh. Tidak dapat menambah tim.');
      }

      let targetTeam: Team | null = null;

      if (dto.teamId) {
        // MODE 1: Pilih Tim yang sudah ada (OFFICIAL atau CUSTOM_TEMP milik EO)
        targetTeam = await manager.findOne(Team, {
          where: { id: dto.teamId },
        });

        if (!targetTeam) {
          throw new NotFoundException('Tim yang dipilih tidak ditemukan.');
        }

        // Cek duplikasi: termasuk yang masih INVITED_TEAM
        const duplicate = await manager.findOne(EventRegistration, {
          where: {
            eventId,
            teamId: targetTeam.id,
            status: In([
              RegistrationStatus.PENDING,
              RegistrationStatus.INVITED_TEAM,
              RegistrationStatus.CONFIRMED,
            ]),
          },
        });

        if (duplicate) {
          throw new ConflictException(
            duplicate.status === RegistrationStatus.INVITED_TEAM
              ? `Undangan untuk tim ${targetTeam.name} sudah dikirim dan menunggu ACC kapten.`
              : `Tim ${targetTeam.name} sudah terdaftar di event ini.`,
          );
        }

        // Perbarui kontak PJ jika diisi EO & tim belum punya kontak
        if (dto.captainName && !targetTeam.captainName) {
          targetTeam.captainName = dto.captainName.trim();
        }
        if (dto.contactPhone && !targetTeam.captainPhone) {
          targetTeam.captainPhone = dto.contactPhone.trim();
        }
        await manager.save(Team, targetTeam);
      } else if (dto.customTeamName) {
        // MODE 2: Buat Tim Custom Temporary baru di tabel `teams`
        const normalizedName = dto.customTeamName.trim().toUpperCase();
        const tempSlug = this.teamsService.generateTempTeamSlug(normalizedName);

        const newTempTeam = manager.create(Team, {
          name: normalizedName,
          publicSlug: tempSlug,
          teamType: TeamType.CUSTOM_TEMP,
          ownerId: null,
          createdById: eoCustomerId,
          captainName: dto.captainName?.trim() || 'PJ Tim Tamu',
          captainPhone: dto.contactPhone?.trim() || null,
        });

        targetTeam = await manager.save(Team, newTempTeam);
      } else {
        throw new BadRequestException('Harap pilih tim terdaftar atau masukkan nama tim custom.');
      }

      const isOfficialTeam = targetTeam.teamType === TeamType.OFFICIAL;
      const initialStatus = isOfficialTeam
        ? RegistrationStatus.INVITED_TEAM
        : RegistrationStatus.CONFIRMED;

      // Simpan registrasi langsung dengan status CONFIRMED
      const registration = manager.create(EventRegistration, {
        eventId,
        teamId: targetTeam.id,
        registeredById: eoCustomerId,
        status: initialStatus,
        amountDue: dto.paidAmount ?? lockedEvent.pricePerTeam ?? 0,
        notes:
          dto.notes ??
          (isOfficialTeam
            ? 'Undangan EO • Menunggu konfirmasi Kapten Tim'
            : 'Manual Input oleh EO'),
      });

      const savedReg = await manager.save(EventRegistration, registration);

      // Hanya kunci slot jika langsung CONFIRMED (tim CUSTOM_TEMP)
      if (initialStatus === RegistrationStatus.CONFIRMED) {
        lockedEvent.filledSlots += 1;
        await manager.save(Event, lockedEvent);
      }

      // Reload dengan relasi team untuk response seragam
      const hydrated = await manager.findOne(EventRegistration, {
        where: { id: savedReg.id },
        relations: {
          team: true,
          player: true,
          registeredBy: true,
        },
      });

      if (initialStatus === RegistrationStatus.CONFIRMED) {
        await this.ensureSparingMatchCreated(manager, lockedEvent);
      }

      return this.formatRegistrationItem(hydrated!);
    });
  }

  async removeConfirmedParticipant(eventId: string, registrationId: string) {
    return this.dataSource.transaction(async (manager) => {
      const lockedEvent = await manager.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!lockedEvent) {
        throw new NotFoundException('Event tidak ditemukan.');
      }

      const registration = await manager.findOne(EventRegistration, {
        where: { id: registrationId, eventId },
      });

      if (!registration) {
        throw new NotFoundException('Data peserta tidak ditemukan.');
      }

      if (registration.status === RegistrationStatus.CONFIRMED) {
        lockedEvent.filledSlots = Math.max(0, lockedEvent.filledSlots - 1);
        await manager.save(Event, lockedEvent);
      }

      registration.status = RegistrationStatus.CANCELLED;
      await manager.save(EventRegistration, registration);

      return { deleted: true, id: registrationId };
    });
  }

  async getPublicEvents(filters: {
    location?: string;
    date?: string;
    type?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const safePage = Math.max(1, Math.floor(filters.page || 1));
    const safeLimit = Math.min(50, Math.max(1, Math.floor(filters.limit || 12)));

    // 1. Query ringan untuk menghitung Summary & urutan prioritas global sebelum paginasi
    const baseQb = this.eventRepository
      .createQueryBuilder('event')
      .leftJoin('event.organizer', 'organizer')
      .leftJoin('event.matches', 'liveMatch', 'liveMatch.status = :liveMatchStatus', {
        liveMatchStatus: MatchStatus.LIVE,
      })
      .where('event.status NOT IN (:...excludedStatuses)', {
        excludedStatuses: [EventStatus.DRAFT, EventStatus.CANCELLED],
      });

    if (filters.location?.trim()) {
      const keyword = `%${filters.location.trim().toLowerCase()}%`;
      baseQb.andWhere(
        `(
          LOWER(event.title) LIKE :keyword OR
          LOWER(event.venueName) LIKE :keyword OR
          LOWER(COALESCE(event.address, '')) LIKE :keyword OR
          LOWER(COALESCE(organizer.name, '')) LIKE :keyword
        )`,
        { keyword },
      );
    }

    if (filters.date?.trim()) {
      const startOfDay = new Date(`${filters.date.trim()}T00:00:00+07:00`);
      const endOfDay = new Date(`${filters.date.trim()}T23:59:59.999+07:00`);
      if (!Number.isNaN(startOfDay.getTime())) {
        baseQb.andWhere('event.eventDate BETWEEN :startOfDay AND :endOfDay', {
          startOfDay,
          endOfDay,
        });
      }
    }

    if (filters.type && filters.type !== 'ALL') {
      baseQb.andWhere('event.eventType = :eventType', { eventType: filters.type });
    }

    const rawRows = await baseQb
      .select([
        'event.id AS id',
        'event.status AS status',
        'event.scheduleStatus AS "scheduleStatus"',
        'event.eventDate AS "eventDate"',
        'event.filledSlots AS "filledSlots"',
        'event.maxSlots AS "maxSlots"',
        'event.createdById AS "createdById"',
      ])
      .addSelect('COUNT(liveMatch.id)', 'liveMatchCount')
      .groupBy('event.id')
      .addGroupBy('event.status')
      .addGroupBy('event.scheduleStatus')
      .addGroupBy('event.eventDate')
      .addGroupBy('event.filledSlots')
      .addGroupBy('event.maxSlots')
      .getRawMany<{
        id: string;
        status: EventStatus;
        scheduleStatus: ScheduleStatus;
        eventDate: Date | string;
        filledSlots: number | string;
        maxSlots: number | string;
        liveMatchCount: string;
      }>();

    const evaluated = rawRows
      .map((row) => {
        let computedStatus: 'LIVE' | 'UPCOMING' | 'COMPLETED' = 'UPCOMING';
        if (row.status === EventStatus.COMPLETED) {
          computedStatus = 'COMPLETED';
        } else if (
          row.status === EventStatus.LIVE ||
          row.scheduleStatus === ScheduleStatus.LIVE ||
          Number(row.liveMatchCount) > 0
        ) {
          computedStatus = 'LIVE';
        }

        return {
          id: row.id,
          computedStatus,
          eventDateMs: new Date(row.eventDate).getTime(),
          filledSlots: Number(row.filledSlots ?? 0),
          maxSlots: Number(row.maxSlots ?? 0),
        };
      })
      .filter((item) =>
        filters.status && filters.status !== 'ALL' ? item.computedStatus === filters.status : true,
      );

    // Hitung summary global (bukan cuma 1 halaman)
    const summary = {
      total: evaluated.length,
      liveCount: evaluated.filter((e) => e.computedStatus === 'LIVE').length,
      openCount: evaluated.filter(
        (e) => e.computedStatus === 'UPCOMING' && e.filledSlots < e.maxSlots,
      ).length,
    };

    const statusPriority: Record<'LIVE' | 'UPCOMING' | 'COMPLETED', number> = {
      LIVE: 0,
      UPCOMING: 1,
      COMPLETED: 2,
    };

    evaluated.sort((a, b) => {
      if (statusPriority[a.computedStatus] !== statusPriority[b.computedStatus]) {
        return statusPriority[a.computedStatus] - statusPriority[b.computedStatus];
      }
      if (a.computedStatus === 'COMPLETED') {
        return b.eventDateMs - a.eventDateMs;
      }
      return a.eventDateMs - b.eventDateMs;
    });

    const totalItems = evaluated.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / safeLimit));
    const startIndex = (safePage - 1) * safeLimit;
    const pagedIds = evaluated.slice(startIndex, startIndex + safeLimit).map((item) => item.id);

    if (pagedIds.length === 0) {
      return {
        items: [],
        meta: {
          page: safePage,
          limit: safeLimit,
          totalItems,
          totalPages,
          hasNextPage: false,
        },
        summary,
      };
    }

    // 2. Hydrate relasi lengkap hanya untuk ID di halaman aktif
    const hydratedEvents = await this.eventRepository
      .createQueryBuilder('event')
      .leftJoinAndSelect('event.organizer', 'organizer')
      .leftJoinAndSelect('event.createdBy', 'createdBy')
      .leftJoinAndSelect('event.matches', 'match')
      .leftJoinAndSelect('match.homeTeam', 'homeTeam')
      .leftJoinAndSelect('match.awayTeam', 'awayTeam')
      .where('event.id IN (:...pagedIds)', { pagedIds })
      .getMany();

    const eventMap = new Map(hydratedEvents.map((evt) => [evt.id, evt]));
    const orderedEvents = pagedIds
      .map((id) => eventMap.get(id))
      .filter((evt): evt is Event => Boolean(evt));

    const items = orderedEvents.map((event) => {
      const matches = [...(event.matches ?? [])].sort(
        (a, b) => (a.matchNumber ?? 0) - (b.matchNumber ?? 0),
      );
      const liveMatch = matches.find((m) => m.status === MatchStatus.LIVE);

      let computedStatus: 'LIVE' | 'UPCOMING' | 'COMPLETED' = 'UPCOMING';
      if (event.status === EventStatus.COMPLETED) {
        computedStatus = 'COMPLETED';
      } else if (
        event.status === EventStatus.LIVE ||
        event.scheduleStatus === ScheduleStatus.LIVE ||
        Boolean(liveMatch)
      ) {
        computedStatus = 'LIVE';
      }

      let liveMatchInfo: string | undefined;
      if (computedStatus === 'LIVE') {
        if (liveMatch) {
          const home = liveMatch.homeTeam?.name ?? liveMatch.homePlaceholder ?? 'HOME';
          const away = liveMatch.awayTeam?.name ?? liveMatch.awayPlaceholder ?? 'AWAY';
          liveMatchInfo = `MATCH #${liveMatch.matchNumber} • ${home.toUpperCase()} ${liveMatch.homeScore ?? 0} - ${liveMatch.awayScore ?? 0} ${away.toUpperCase()}`;
        } else {
          liveMatchInfo = 'PERTANDINGAN SEDANG BERLANGSUNG • LIVE';
        }
      } else if (computedStatus === 'COMPLETED') {
        const finalMatch = [...matches]
          .reverse()
          .find(
            (m) =>
              m.status === MatchStatus.FINISHED &&
              m.roundLabel?.toUpperCase().includes('FINAL') &&
              !m.roundLabel?.toUpperCase().includes('SEMIFINAL') &&
              !m.roundLabel?.toUpperCase().includes('PEREMPAT'),
          );

        if (finalMatch && finalMatch.homeScore !== null && finalMatch.awayScore !== null) {
          const champion =
            finalMatch.homeScore > finalMatch.awayScore
              ? finalMatch.homeTeam?.name
              : finalMatch.awayScore > finalMatch.homeScore
                ? finalMatch.awayTeam?.name
                : null;
          liveMatchInfo = champion
            ? `JUARA: ${champion.toUpperCase()}`
            : 'TURNAMEN SELESAI • REKAP TERSEDIA';
        } else {
          liveMatchInfo = 'EVENT SELESAI • LIHAT REKAP & STATISTIK';
        }
      }

      const addressParts = (event.address ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const cityLabel =
        addressParts.length >= 2
          ? addressParts[addressParts.length - 1]
          : addressParts[0] || event.venueName;

      const isQuickSparing = !event.organizerId || !event.organizer;

      return {
        id: event.id,
        slug: event.slug,
        title: event.title,
        organizerSlug: isQuickSparing ? null : event.organizer!.slug,
        organizerName: isQuickSparing
          ? `Sparing • ${event.createdBy?.fullName ?? 'Komunitas'}`
          : event.organizer!.name,
        organizerLogo: isQuickSparing ? null : (event.organizer!.logoUrl ?? null),
        isOrganizerVerified: isQuickSparing
          ? false
          : Boolean((event.organizer as { verified?: boolean })?.verified),
        eventType: event.eventType,
        status: computedStatus,
        city: cityLabel,
        venueName: event.venueName,
        pitchName: event.pitchName ?? 'Lapangan Utama',
        eventDate: event.eventDate.toISOString(),
        pricePerTeam: event.pricePerTeam ?? 0,
        pricePerSlot: event.pricePerSlot ?? 0,
        filledSlots: event.filledSlots ?? 0,
        maxSlots: event.maxSlots ?? 0,
        createdBy: event.createdBy ?? null,
        includeBibs: Boolean(event.includeBibs),
        includeReferee: Boolean(event.includeReferee),
        includePhotographer: Boolean(event.includePhotographer),
        includeWater: Boolean(event.includeWater),
        includeFirstAid: Boolean(event.includeFirstAid),
        includeLaundry: Boolean(event.includeLaundry),
        includeLiveStats: Boolean(event.isPremiumUnlocked),
        liveMatchInfo,
      };
    });

    return {
      items,
      meta: {
        page: safePage,
        limit: safeLimit,
        totalItems,
        totalPages,
        hasNextPage: safePage < totalPages,
      },
      summary,
    };
  }

  // 2. Create Quick Sparing (organizerId = null, Score-Only gratis selamanya)
  async createSparingEvent(customerId: string, dto: CreateSparingDto) {
    const homeTeam = await this.teamRepGuard.verifyTeamRepresentative(customerId, dto.homeTeamId);

    if (dto.mode === SparingCreationMode.INSTANT_KICKOFF) {
      if (!dto.awayTeamId && !dto.customAwayTeamName?.trim()) {
        throw new BadRequestException(
          'Pilih tim lawan terdaftar atau isi nama tim lawan custom untuk Instant Kick-Off.',
        );
      }
      if (dto.awayTeamId && dto.awayTeamId === dto.homeTeamId) {
        throw new BadRequestException('Tim tuan rumah dan tim lawan tidak boleh sama.');
      }
    }

    return this.dataSource.transaction(async (manager) => {
      let awayTeam: Team | null = null;

      if (dto.mode === SparingCreationMode.INSTANT_KICKOFF) {
        if (dto.awayTeamId) {
          awayTeam = await manager.findOne(Team, { where: { id: dto.awayTeamId } });
          if (!awayTeam) throw new NotFoundException('Tim lawan tidak ditemukan.');
        } else if (dto.customAwayTeamName?.trim()) {
          const normalizedName = dto.customAwayTeamName.trim().toUpperCase();
          awayTeam = manager.create(Team, {
            name: normalizedName,
            publicSlug: this.teamsService.generateTempTeamSlug(normalizedName),
            teamType: TeamType.CUSTOM_TEMP,
            ownerId: null,
            createdById: customerId,
            captainName: dto.awayCaptainName?.trim() || 'PJ Tim Lawan',
            captainPhone: dto.awayContactPhone?.trim() || null,
          });
          awayTeam = await manager.save(Team, awayTeam);
        }
      }

      const defaultTitle = awayTeam
        ? `SPARING: ${homeTeam.name} VS ${awayTeam.name}`
        : `OPEN SPARING: ${homeTeam.name} vs CHALLENGER`;

      const finalTitle = (dto.title?.trim() || defaultTitle).slice(0, 150);
      const slugBase = finalTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const slug = `${slugBase}-${Math.random().toString(36).slice(2, 7)}`;

      const isInstant = Boolean(awayTeam);

      const event = manager.create(Event, {
        createdById: customerId,
        organizerId: null, // Quick Sparing tidak terikat EO
        title: finalTitle,
        slug,
        eventType: EventType.SPARING,
        sportType: dto.sportType ?? SportType.MINI_SOCCER,
        status: EventStatus.PUBLISHED,
        scheduleStatus: isInstant ? ScheduleStatus.PUBLISHED : ScheduleStatus.NONE,
        bannerUrl: dto.bannerUrl ?? null,
        venueName: dto.venueName.trim(),
        pitchName: dto.pitchName?.trim() || null,
        address: dto.address?.trim() || null,
        eventDate: new Date(dto.eventDate),
        durationMinutes: dto.durationMinutes,
        defaultMatchDuration: dto.durationMinutes,
        defaultBreakMinutes: 0,
        pitchCount: 1,
        gameFormat: dto.gameFormat,
        includeReferee: dto.includeReferee ?? false,
        includePhotographer: dto.includePhotographer ?? false,
        includeWater: dto.includeWater ?? false,
        includeBibs: dto.includeBibs ?? false,
        pricePerSlot: 0,
        pricePerTeam: dto.pricePerTeam ?? 0,
        maxSlots: 2,
        filledSlots: isInstant ? 2 : 1,
        showParticipants: true,
        isPremiumUnlocked: false, // Score-only gratis selamanya; Pro opsional via /unlock-premium
      });

      const savedEvent = await manager.save(Event, event);

      // Slot 1: Home Team (langsung CONFIRMED)
      await manager.save(
        EventRegistration,
        manager.create(EventRegistration, {
          eventId: savedEvent.id,
          registeredById: customerId,
          teamId: homeTeam.id,
          status: RegistrationStatus.CONFIRMED,
          amountDue: dto.pricePerTeam ?? 0,
          notes: 'Host Team (Sparing)',
        }),
      );

      let createdMatch: Match | null = null;

      // Jika Instant Kick-Off -> Slot 2 Away Team + 1 Match langsung terbentuk gratis
      if (awayTeam) {
        await manager.save(
          EventRegistration,
          manager.create(EventRegistration, {
            eventId: savedEvent.id,
            registeredById: customerId,
            teamId: awayTeam.id,
            status: RegistrationStatus.CONFIRMED,
            amountDue: dto.pricePerTeam ?? 0,
            notes: 'Challenger Team (Instant Kick-Off)',
          }),
        );

        const kickoffWib = new Intl.DateTimeFormat('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'Asia/Jakarta',
        }).format(new Date(dto.eventDate));

        createdMatch = await manager.save(
          Match,
          manager.create(Match, {
            eventId: savedEvent.id,
            matchNumber: 1,
            roundNumber: 1,
            roundLabel: 'SPARING MATCH',
            kickoffTime: kickoffWib,
            startTime: kickoffWib,
            matchDuration: dto.durationMinutes,
            bufferDuration: 0,
            venueName: savedEvent.venueName,
            pitchName: savedEvent.pitchName ?? 'Lapangan Utama',
            homeTeamId: homeTeam.id,
            awayTeamId: awayTeam.id,
            homeScore: 0,
            awayScore: 0,
            status: MatchStatus.SCHEDULED,
            isVerifiedStats: false,
          }),
        );
      }

      return {
        event: savedEvent,
        match: createdMatch,
      };
    });
  }

  // 3. List Sparing milik user (untuk Dashboard Hub)
  async getMySparingEvents(customerId: string) {
    return this.eventRepository.find({
      where: {
        createdById: customerId,
        eventType: EventType.SPARING,
      },
      relations: {
        registrations: { team: true },
        matches: { homeTeam: true, awayTeam: true },
      },
      order: { eventDate: 'DESC' },
      take: 10,
    });
  }

  // 4. Unilateral 1-Tap Pro Unlock (siapa saja yang punya kuota pass bisa membuka fitur Pro untuk event ini)
  async unlockPremiumForEvent(eventId: string, customerId: string) {
    return this.dataSource.transaction(async (manager) => {
      const event = await manager.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!event) throw new NotFoundException('Event tidak ditemukan.');

      if (event.isPremiumUnlocked) {
        return { unlocked: true, eventId: event.id };
      }

      await this.subscriptionsService.consumePremiumQuotaForEvent(
        manager,
        customerId,
        event.id,
        event.organizerId,
      );

      event.isPremiumUnlocked = true;
      await manager.save(Event, event);

      await manager.update(Match, { eventId: event.id }, { isVerifiedStats: true });

      return { unlocked: true, eventId: event.id };
    });
  }

  /**
   * 5. CAPTAIN / OWNER TIM: MELIHAT UNDANGAN EVENT MASUK UNTUK SEMUA TIM YANG DIKELOLA
   */
  async getMyTeamEventInvitations(customerId: string) {
    // Cari tim di mana user adalah owner/creator ATAU kapten aktif
    const ownedTeams = await this.dataSource.getRepository(Team).find({
      where: [{ createdById: customerId }, { ownerId: customerId }],
      select: { id: true },
    });

    const player = await this.playerRepository.findOne({
      where: { customerId },
      select: { id: true },
    });

    let captainTeamIds: string[] = [];
    if (player) {
      const captainMemberships = await this.dataSource.getRepository(TeamPlayer).find({
        where: {
          playerId: player.id,
          role: TeamPlayerRole.CAPTAIN,
          isActive: true,
        },
        select: { teamId: true },
      });
      captainTeamIds = captainMemberships.map((m) => m.teamId);
    }

    const managedTeamIds = Array.from(new Set([...ownedTeams.map((t) => t.id), ...captainTeamIds]));

    if (managedTeamIds.length === 0) return [];

    const invitations = await this.registrationRepository.find({
      where: {
        teamId: In(managedTeamIds),
        status: RegistrationStatus.INVITED_TEAM,
      },
      relations: {
        team: true,
        event: {
          organizer: true,
        },
      },
      order: { createdAt: 'DESC' },
    });

    return invitations
      .filter((inv) => inv.event && inv.event.status !== EventStatus.CANCELLED)
      .map((inv) => ({
        id: inv.id,
        teamId: inv.teamId,
        teamName: inv.team?.name ?? 'Tim',
        teamLogoUrl: inv.team?.logoUrl ?? null,
        teamSlug: inv.team?.publicSlug ?? null,
        amountDue: inv.amountDue ?? 0,
        notes: inv.notes ?? null,
        createdAt: inv.createdAt,
        event: {
          id: inv.event.id,
          slug: inv.event.slug,
          title: inv.event.title,
          eventType: inv.event.eventType,
          venueName: inv.event.venueName,
          pitchName: inv.event.pitchName ?? null,
          eventDate: inv.event.eventDate,
          gameFormat: inv.event.gameFormat,
          filledSlots: inv.event.filledSlots,
          maxSlots: inv.event.maxSlots,
          organizerName: inv.event.organizer?.name ?? 'Penyelenggara',
          bankAccountInfo: inv.event.organizer?.bankAccountInfo ?? null,
        },
      }));
  }

  /**
   * 6. CAPTAIN / OWNER TIM: ACC ATAU TOLAK UNDANGAN EVENT DARI EO
   */
  async respondToTeamEventInvitation(
    registrationId: string,
    customerId: string,
    action: 'ACCEPT' | 'REJECT',
    paymentProofUrl?: string,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const registration = await manager.findOne(EventRegistration, {
        where: { id: registrationId },
        relations: {
          team: true,
          event: true,
        },
      });

      if (!registration || registration.status !== RegistrationStatus.INVITED_TEAM) {
        throw new NotFoundException('Undangan event tidak ditemukan atau sudah diproses.');
      }

      if (!registration.teamId) {
        throw new BadRequestException('Undangan ini tidak terikat dengan tim.');
      }

      // Pastikan user adalah owner atau kapten aktif tim tersebut
      await this.teamRepGuard.verifyTeamRepresentative(customerId, registration.teamId);

      const lockedEvent = await manager.findOne(Event, {
        where: { id: registration.eventId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!lockedEvent) {
        throw new NotFoundException('Event tidak ditemukan.');
      }

      if (action === 'REJECT') {
        registration.status = RegistrationStatus.REJECTED;
        registration.notes = 'Undangan ditolak oleh perwakilan tim.';
        await manager.save(EventRegistration, registration);
        return {
          status: RegistrationStatus.REJECTED,
          message: 'Undangan event telah ditolak.',
        };
      }

      if (lockedEvent.filledSlots >= lockedEvent.maxSlots) {
        throw new ConflictException('Maaf, kuota slot event ini sudah penuh.');
      }

      // Jika event gratis (amountDue <= 0), langsung CONFIRMED & kunci slot
      // Jika berbayar, masuk status PENDING agar EO memverifikasi pembayaran
      const isFree = (registration.amountDue ?? 0) <= 0;
      registration.status = isFree ? RegistrationStatus.CONFIRMED : RegistrationStatus.PENDING;

      if (paymentProofUrl) {
        registration.paymentProofUrl = paymentProofUrl;
      }
      registration.notes = isFree
        ? 'Undangan diterima oleh perwakilan tim'
        : 'Undangan diterima • Menunggu verifikasi pembayaran oleh EO';

      await manager.save(EventRegistration, registration);

      if (isFree) {
        lockedEvent.filledSlots += 1;
        await manager.save(Event, lockedEvent);
        await this.ensureSparingMatchCreated(manager, lockedEvent);
      }

      return {
        status: registration.status,
        eventSlug: lockedEvent.slug,
        message: isFree
          ? `Tim ${registration.team?.name ?? ''} resmi terkonfirmasi mengikuti ${lockedEvent.title}!`
          : `Undangan diterima! Silakan selesaikan pembayaran untuk mengamankan slot tim.`,
      };
    });
  }
}
