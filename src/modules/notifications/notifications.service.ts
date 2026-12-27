import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import * as webPush from 'web-push';
import { TeamPlayer } from '../players/entities/team_players.entity.js';
import { Player } from '../players/entities/player.entity.js';
import { Team } from '../teams/entities/team.entity.js';
import {
  EventRegistration,
  RegistrationStatus,
} from '../organizers/entities/event-registration.entity.js';
import { EventStatus, TeamPlayerRole, TeamPlayerStatus } from '../../common/enums/identity.enum.js';
import { PushSubscription } from './entities/push-subscription.entity.js';
import { SubscribePushDto } from './dto/push-subscription.dto.js';

export type PendingActionType =
  | 'TEAM_INVITE_PLAYER' // Tim mengundang user (sebagai pemain)
  | 'TEAM_JOIN_REQUEST' // Pemain meminta bergabung ke tim (user sebagai kapten/owner)
  | 'EVENT_INVITE_TEAM' // EO mengundang tim ke event (user sebagai kapten/owner)
  | 'EVENT_REGISTRATION_PENDING'; // pemain request join open list

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  icon?: string;
  tag?: string;
  data?: Record<string, any>;
}

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  private pushEnabled = false;

  constructor(
    @InjectRepository(Player)
    private readonly playerRepository: Repository<Player>,
    @InjectRepository(Team)
    private readonly teamRepository: Repository<Team>,
    @InjectRepository(TeamPlayer)
    private readonly teamPlayerRepository: Repository<TeamPlayer>,
    @InjectRepository(EventRegistration)
    private readonly registrationRepository: Repository<EventRegistration>,
    @InjectRepository(PushSubscription)
    private readonly pushSubscriptionRepository: Repository<PushSubscription>,
  ) {}

  onModuleInit() {
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT || 'mailto:admin@kastabola.id';

    if (publicKey && privateKey) {
      webPush.setVapidDetails(subject, publicKey, privateKey);
      this.pushEnabled = true;
      this.logger.log('Web Push VAPID initialized successfully');
    } else {
      this.logger.warn('VAPID keys not found in env. Web Push is disabled.');
    }
  }

  getVapidPublicKey() {
    return {
      publicKey: process.env.VAPID_PUBLIC_KEY ?? null,
    };
  }

  async subscribePush(customerId: string, dto: SubscribePushDto, userAgent?: string) {
    const existing = await this.pushSubscriptionRepository.findOne({
      where: { endpoint: dto.endpoint },
    });

    if (existing) {
      existing.customerId = customerId;
      existing.p256dh = dto.keys.p256dh;
      existing.auth = dto.keys.auth;
      existing.userAgent = dto.userAgent ?? userAgent ?? existing.userAgent;
      existing.isActive = true;
      await this.pushSubscriptionRepository.save(existing);
      return { success: true, id: existing.id };
    }

    const created = this.pushSubscriptionRepository.create({
      customerId,
      endpoint: dto.endpoint,
      p256dh: dto.keys.p256dh,
      auth: dto.keys.auth,
      userAgent: dto.userAgent ?? userAgent ?? null,
      isActive: true,
    });

    const saved = await this.pushSubscriptionRepository.save(created);
    return { success: true, id: saved.id };
  }

  async unsubscribePush(customerId: string, endpoint: string) {
    await this.pushSubscriptionRepository.delete({
      customerId,
      endpoint,
    });
    return { success: true };
  }

  async sendPushToCustomer(customerId: string, payload: PushPayload) {
    if (!this.pushEnabled || !customerId) return;

    const subscriptions = await this.pushSubscriptionRepository.find({
      where: { customerId, isActive: true },
    });

    if (subscriptions.length === 0) return;

    const body = JSON.stringify({
      title: payload.title,
      body: payload.body,
      icon: payload.icon ?? '/icons/icon-192x192.png',
      badge: '/icons/icon-192x192.png',
      tag: payload.tag,
      url: payload.url ?? '/',
      data: payload.data ?? {},
    });

    await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          const res = await webPush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            body,
          );
          this.logger.log(`Push sent to ${sub.id} - status: ${res.statusCode}`);
        } catch (err: any) {
          // 404 / 410 berarti subscription sudah tidak valid di browser/device tersebut
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            await this.pushSubscriptionRepository.delete({ id: sub.id });
            this.logger.debug(`Removed expired push subscription: ${sub.id}`);
          } else {
            this.logger.warn(`Failed to send push to ${sub.id}: ${err?.message || err}`);
          }
        }
      }),
    );
  }

  /**
   * Helper untuk kirim notif ke semua pengelola tim (Owner, Creator, & Kapten aktif)
   */
  async sendPushToTeamManagers(teamId: string, payload: PushPayload, excludeCustomerId?: string) {
    const team = await this.teamRepository.findOne({
      where: { id: teamId },
      select: { id: true, ownerId: true, createdById: true },
    });

    if (!team) return;

    const captainRows = await this.teamPlayerRepository.find({
      where: {
        teamId,
        role: TeamPlayerRole.CAPTAIN,
        isActive: true,
      },
      relations: { player: true },
    });

    const targetIds = new Set<string>();
    if (team.ownerId) targetIds.add(team.ownerId);
    if (team.createdById) targetIds.add(team.createdById);
    for (const row of captainRows) {
      if (row.player?.customerId) {
        targetIds.add(row.player.customerId);
      }
    }

    if (excludeCustomerId) {
      targetIds.delete(excludeCustomerId);
    }

    await Promise.allSettled(
      Array.from(targetIds).map((cid) => this.sendPushToCustomer(cid, payload)),
    );
  }

  async getPendingActions(customerId: string) {
    if (!customerId) {
      return { totalCount: 0, items: [] };
    }

    const player = await this.playerRepository.findOne({
      where: { customerId },
      select: { id: true },
    });

    // 1. Cari semua tim yang dikelola user (Owner/Creator atau Kapten aktif)
    const ownedTeams = await this.teamRepository.find({
      where: [{ createdById: customerId }, { ownerId: customerId }],
      select: { id: true },
    });

    let captainTeamIds: string[] = [];
    if (player) {
      const captainRows = await this.teamPlayerRepository.find({
        where: {
          playerId: player.id,
          role: TeamPlayerRole.CAPTAIN,
          isActive: true,
        },
        select: { teamId: true },
      });
      captainTeamIds = captainRows.map((r) => r.teamId);
    }

    const managedTeamIds = Array.from(new Set([...ownedTeams.map((t) => t.id), ...captainTeamIds]));

    // Kondisi query C: undangan via tim (managedTeamIds) ATAU undangan individu Open Match (playerId)
    const registrationWhere: any[] = [];

    // 1. Undangan untuk TIM yang dikelola user (sebagai Owner / Kapten tim)
    if (managedTeamIds.length > 0) {
      registrationWhere.push({
        teamId: In(managedTeamIds),
        status: RegistrationStatus.INVITED_TEAM,
      });
    }

    // 2. Pendaftaran PENDING masuk ke event milik user ini (sebagai Host / EO)
    registrationWhere.push({
      event: { createdById: customerId }, // sesuaikan jika kolom owner-nya berbeda di entity Event
      status: RegistrationStatus.PENDING,
    });

    // 2. Jalankan 3 query secara paralel
    const [playerInvites, squadJoinRequests, eventInvites] = await Promise.all([
      // A. Undangan tim masuk untuk pemain ini
      player
        ? this.teamPlayerRepository.find({
            where: {
              playerId: player.id,
              status: TeamPlayerStatus.PENDING_PLAYER,
            },
            relations: { team: true },
            order: { createdAt: 'DESC' },
          })
        : Promise.resolve([]),

      // B. Request pemain ingin gabung ke tim yang dikelola user
      managedTeamIds.length > 0
        ? this.teamPlayerRepository.find({
            where: {
              teamId: In(managedTeamIds),
              status: TeamPlayerStatus.PENDING_TEAM,
            },
            relations: { team: true, player: true },
            order: { createdAt: 'DESC' },
          })
        : Promise.resolve([]),

      // C. Undangan manual event dari EO (bisa untuk tim ATAU individu di Open Match)
      registrationWhere.length > 0
        ? this.registrationRepository.find({
            where: registrationWhere,
            relations: {
              team: true,
              player: true,
              event: { organizer: true },
            },
            order: { createdAt: 'DESC' },
          })
        : Promise.resolve([]),
    ]);

    const items: Array<{
      id: string;
      type: PendingActionType;
      title: string;
      subtitle: string;
      badgeLabel: string;
      avatarUrl: string | null;
      targetHref: string | null;
      meta: Record<string, any>;
      createdAt: string;
    }> = [];

    // Format A: Undangan Tim -> Pemain
    for (const inv of playerInvites) {
      items.push({
        id: inv.id,
        type: 'TEAM_INVITE_PLAYER',
        title: inv.team?.name ?? 'Tim KastaBola',
        subtitle: inv.number
          ? `Mengundangmu bergabung ke skuad (No. #${inv.number})`
          : 'Mengundangmu bergabung ke skuad tim',
        badgeLabel: 'UNDANGAN TIM',
        avatarUrl: inv.team?.logoUrl ?? null,
        targetHref: inv.team?.publicSlug ? `/t/${inv.team.publicSlug}` : null,
        meta: {
          membershipId: inv.id,
          teamId: inv.teamId,
          teamSlug: inv.team?.publicSlug ?? null,
          jerseyNumber: inv.number ?? null,
          role: inv.role,
        },
        createdAt: inv.createdAt.toISOString(),
      });
    }

    // Format B: Request Join Pemain -> Kapten Tim
    for (const req of squadJoinRequests) {
      const playerName = req.player?.nickname || req.player?.fullName || 'Pemain';
      items.push({
        id: req.id,
        type: 'TEAM_JOIN_REQUEST',
        title: playerName,
        subtitle: `Ingin bergabung ke ${req.team?.name ?? 'timmu'} (${req.player?.position ?? 'PLAYER'})`,
        badgeLabel: 'REQUEST SKUAD',
        avatarUrl: req.player?.avatarUrl ?? null,
        targetHref: req.player?.nickname ? `/p/${encodeURIComponent(req.player.nickname)}` : null,
        meta: {
          membershipId: req.id,
          teamId: req.teamId,
          teamName: req.team?.name ?? 'Tim',
          teamSlug: req.team?.publicSlug ?? null,
          playerId: req.playerId,
        },
        createdAt: req.createdAt.toISOString(),
      });
    }

    // Format C: Pendaftaran PENDING masuk ke Event EO ATAU Undangan Event EO -> Tim
    const seenRegistrationIds = new Set<string>();
    for (const reg of eventInvites) {
      if (seenRegistrationIds.has(reg.id)) continue;
      seenRegistrationIds.add(reg.id);

      if (!reg.event || reg.event.status === EventStatus.CANCELLED) continue;

      const isOpenMatch = !reg.teamId || reg.event.eventType === 'OPEN_MATCH';
      const isPending = reg.status === RegistrationStatus.PENDING;
      const isFree = (reg.amountDue ?? 0) <= 0;
      const feeLabel = isFree
        ? 'Gratis'
        : `HTM Rp ${Number(reg.amountDue).toLocaleString('id-ID')}`;
      const organizerName = reg.event.organizer?.name ?? 'EO';
      const applicantName = isOpenMatch
        ? reg.player?.nickname || reg.player?.fullName || 'Pemain'
        : reg.team?.name || 'Tim';

      items.push({
        id: reg.id,
        type: isPending ? 'EVENT_REGISTRATION_PENDING' : 'EVENT_INVITE_TEAM',
        title: isPending ? applicantName : reg.event.title,
        subtitle: isPending
          ? `Mendaftar ke ${reg.event.title} • ${feeLabel}`
          : `Tim ${reg.team?.name ?? ''} diundang oleh ${organizerName} • ${feeLabel}`,
        badgeLabel: isPending
          ? isOpenMatch
            ? 'ACC OPEN MATCH'
            : 'ACC PENDAFTAR'
          : 'UNDANGAN EVENT',
        avatarUrl: isPending
          ? ((isOpenMatch ? reg.player?.avatarUrl : reg.team?.logoUrl) ??
            reg.event.organizer?.logoUrl ??
            null)
          : (reg.event.organizer?.logoUrl ?? reg.team?.logoUrl ?? null),
        targetHref: isPending
          ? reg.event.slug
            ? `/e/${reg.event.slug}/manage`
            : null
          : reg.event.slug
            ? `/e/${reg.event.slug}`
            : null,
        meta: {
          registrationId: reg.id,
          eventId: reg.eventId,
          eventSlug: reg.event.slug,
          status: reg.status,
          isOpenMatch,
          teamId: reg.teamId ?? null,
          teamName: reg.team?.name ?? null,
          playerId: reg.playerId ?? null,
          amountDue: reg.amountDue ?? 0,
        },
        createdAt: reg.createdAt.toISOString(),
      });
    }

    // Urutkan dari yang paling baru masuk
    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      totalCount: items.length,
      items,
    };
  }
}

// contoh penggunaan:
// void this.notificationsService.sendPushToTeamManagers(
//   team.id,
//   {
//     title: 'Permintaan Gabung Skuad',
//     body: `${playerName} ingin bergabung ke ${team.name}`,
//     url: `/t/${team.publicSlug}`,
//     tag: `join-req-${membership.id}`,
//   },
//   customerId,
// );

// if (targetPlayer.customerId) {
//   void this.notificationsService.sendPushToCustomer(targetPlayer.customerId, {
//     title: 'Selamat Datang di Skuad!',
//     body: `Kamu resmi bergabung ke ${team.name}`,
//     url: `/t/${team.publicSlug}`,
//     tag: `team-acc-${membership.id}`,
//   });
// }
