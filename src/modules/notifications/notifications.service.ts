import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { TeamPlayer } from '../players/entities/team_players.entity.js';
import { Player } from '../players/entities/player.entity.js';
import { Team } from '../teams/entities/team.entity.js';
import { EventRegistration, RegistrationStatus } from '../organizers/entities/event-registration.entity.js';
import { EventStatus, TeamPlayerRole, TeamPlayerStatus } from '../../common/enums/identity.enum.js';

export type PendingActionType =
  | 'TEAM_INVITE_PLAYER'   // Tim mengundang user (sebagai pemain)
  | 'TEAM_JOIN_REQUEST'    // Pemain meminta bergabung ke tim (user sebagai kapten/owner)
  | 'EVENT_INVITE_TEAM';   // EO mengundang tim ke event (user sebagai kapten/owner)

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Player)
    private readonly playerRepository: Repository<Player>,
    @InjectRepository(Team)
    private readonly teamRepository: Repository<Team>,
    @InjectRepository(TeamPlayer)
    private readonly teamPlayerRepository: Repository<TeamPlayer>,
    @InjectRepository(EventRegistration)
    private readonly registrationRepository: Repository<EventRegistration>,
  ) {}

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

    const managedTeamIds = Array.from(
      new Set([...ownedTeams.map((t) => t.id), ...captainTeamIds]),
    );

    // 2. Jalankan 3 query secara paralel
    const [playerInvites, squadJoinRequests, teamEventInvites] = await Promise.all([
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

      // C. Undangan manual event dari EO untuk tim yang dikelola user
      managedTeamIds.length > 0
        ? this.registrationRepository.find({
            where: {
              teamId: In(managedTeamIds),
              status: RegistrationStatus.INVITED_TEAM,
            },
            relations: {
              team: true,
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
        targetHref: req.player?.nickname
          ? `/p/${encodeURIComponent(req.player.nickname)}`
          : null,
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

    // Format C: Undangan Event EO -> Kapten Tim
    for (const reg of teamEventInvites) {
      if (!reg.event || reg.event.status === EventStatus.CANCELLED) continue;
      const isFree = (reg.amountDue ?? 0) <= 0;
      items.push({
        id: reg.id,
        type: 'EVENT_INVITE_TEAM',
        title: reg.event.title,
        subtitle: `Tim ${reg.team?.name ?? ''} diundang oleh ${reg.event.organizer?.name ?? 'EO'} • ${
          isFree ? 'Gratis' : `HTM Rp ${Number(reg.amountDue).toLocaleString('id-ID')}`
        }`,
        badgeLabel: 'UNDANGAN EVENT',
        avatarUrl: reg.event.organizer?.logoUrl ?? reg.team?.logoUrl ?? null,
        targetHref: reg.event.slug ? `/e/${reg.event.slug}` : null,
        meta: {
          registrationId: reg.id,
          eventId: reg.eventId,
          eventSlug: reg.event.slug,
          teamId: reg.teamId,
          teamName: reg.team?.name ?? 'Tim',
          amountDue: reg.amountDue ?? 0,
        },
        createdAt: reg.createdAt.toISOString(),
      });
    }

    // Urutkan dari yang paling baru masuk
    items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    return {
      totalCount: items.length,
      items,
    };
  }
}