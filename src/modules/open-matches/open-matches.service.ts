import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { OpenMatchSquad } from './entities/open-match-squad.entity.js';
import { OpenMatchSquadMember } from './entities/open-match-squad-member.entity.js';
import { Event } from '../organizers/entities/event.entity.js';
import {
  EventRegistration,
  RegistrationStatus,
} from '../organizers/entities/event-registration.entity.js';
import { Match } from '../matches/entities/match.entity.js';
import { MatchLineup } from '../matches/entities/match-lineup.entity.js';
import {
  GameMode,
  MatchStatus,
  PlayerPosition,
  ScheduleStatus,
} from '../../common/enums/identity.enum.js';
import {
  DraftSquadsDto,
  MoveSquadMemberDto,
  CreateQuickMatchDto,
  GenerateOpenMatchScheduleDto,
  SquadDraftMode,
  OpenMatchScheduleMode,
} from './dto/open-match.dto.js';
import { UpdateOpenMatchSquadDto } from './dto/update-open-match-squad.dto.js';

const DEFAULT_SQUAD_PRESETS = [
  { name: 'Tim Merah', color: '#EF4444' },
  { name: 'Tim Kuning', color: '#EAB308' },
  { name: 'Tim Biru', color: '#3B82F6' },
  { name: 'Tim Hijau', color: '#10B981' },
  { name: 'Tim Oranye', color: '#F97316' },
  { name: 'Tim Ungu', color: '#8B5CF6' },
];

@Injectable()
export class OpenMatchesService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(OpenMatchSquad)
    private readonly squadRepo: Repository<OpenMatchSquad>,
    @InjectRepository(OpenMatchSquadMember)
    private readonly memberRepo: Repository<OpenMatchSquadMember>,
    @InjectRepository(EventRegistration)
    private readonly registrationRepo: Repository<EventRegistration>,
  ) {}

  async getSquads(eventId: string) {
    const [squads, confirmedRegs] = await Promise.all([
      this.squadRepo.find({
        where: { eventId },
        relations: {
          members: {
            player: true,
          },
        },
        order: { sortOrder: 'ASC', createdAt: 'ASC' },
      }),
      this.registrationRepo.find({
        where: {
          eventId,
          status: RegistrationStatus.CONFIRMED,
        },
        relations: { player: true },
        order: { createdAt: 'ASC' },
      }),
    ]);

    const assignedPlayerIds = new Set<string>();
    for (const squad of squads) {
      for (const m of squad.members ?? []) {
        assignedPlayerIds.add(m.playerId);
      }
    }

    const unassignedPlayers = confirmedRegs
      .filter((reg) => reg.playerId && !assignedPlayerIds.has(reg.playerId))
      .map((reg) => ({
        registrationId: reg.id,
        playerId: reg.playerId!,
        fullName: reg.player?.fullName ?? 'Pemain',
        nickname: reg.player?.nickname ?? null,
        avatarUrl: reg.player?.avatarUrl ?? null,
        position: reg.player?.position ?? null,
      }));

    return {
      squads: squads.map((s) => ({
        id: s.id,
        name: s.name,
        color: s.color,
        sortOrder: s.sortOrder,
        members: (s.members ?? []).map((m) => ({
          id: m.id,
          playerId: m.playerId,
          registrationId: m.registrationId,
          fullName: m.player?.fullName ?? 'Pemain',
          nickname: m.player?.nickname ?? null,
          avatarUrl: m.player?.avatarUrl ?? null,
          position: m.position ?? m.player?.position ?? null,
          isCaptain: m.isCaptain,
        })),
      })),
      unassignedPlayers,
    };
  }

  async draftSquads(eventId: string, dto: DraftSquadsDto) {
    await this.dataSource.transaction(async (manager) => {
      const event = await manager.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!event) {
        throw new NotFoundException('Event tidak ditemukan.');
      }

      // Reset squad lama (members otomatis terhapus via ON DELETE CASCADE)
      await manager.delete(OpenMatchSquad, { eventId });

      const squadsToCreate = Array.from({ length: dto.squadCount }, (_, idx) => {
        const preset = DEFAULT_SQUAD_PRESETS[idx] ?? {
          name: `Tim ${idx + 1}`,
          color: '#64748B',
        };
        return manager.create(OpenMatchSquad, {
          eventId,
          name: preset.name,
          color: preset.color,
          sortOrder: idx,
        });
      });

      const savedSquads = await manager.save(OpenMatchSquad, squadsToCreate);

      if (dto.mode === SquadDraftMode.AUTO_SHUFFLE) {
        const confirmedRegs = await manager.find(EventRegistration, {
          where: { eventId, status: RegistrationStatus.CONFIRMED },
          relations: { player: true },
          order: { createdAt: 'ASC' },
        });

        const validRegs = confirmedRegs.filter((r) => Boolean(r.playerId));
        if (validRegs.length < dto.squadCount) {
          throw new BadRequestException(
            `Minimal dibutuhkan ${dto.squadCount} pemain terkonfirmasi untuk membagi menjadi ${dto.squadCount} tim.`,
          );
        }

        const shuffle = <T>(arr: T[]): T[] => {
          const copy = [...arr];
          for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
          }
          return copy;
        };

        let orderedRegs = validRegs;
        if (dto.balanceGoalkeepers !== false) {
          const gks = shuffle(validRegs.filter((r) => r.player?.position === PlayerPosition.GK));
          const outfield = shuffle(
            validRegs.filter((r) => r.player?.position !== PlayerPosition.GK),
          );
          orderedRegs = [...gks, ...outfield];
        } else {
          orderedRegs = shuffle(validRegs);
        }

        const membersToSave = orderedRegs.map((reg, idx) => {
          const squad = savedSquads[idx % savedSquads.length];
          return manager.create(OpenMatchSquadMember, {
            eventId,
            squadId: squad.id,
            registrationId: reg.id,
            playerId: reg.playerId!,
            position: reg.player?.position ?? null,
            isCaptain: false,
          });
        });

        await manager.save(OpenMatchSquadMember, membersToSave);
      }
    });

    return this.getSquads(eventId);
  }

  async moveMember(eventId: string, dto: MoveSquadMemberDto) {
    await this.dataSource.transaction(async (manager) => {
      const reg = await manager.findOne(EventRegistration, {
        where: {
          eventId,
          playerId: dto.playerId,
          status: RegistrationStatus.CONFIRMED,
        },
        relations: { player: true },
      });

      if (!reg) {
        throw new NotFoundException(
          'Pemain tidak ditemukan atau belum terkonfirmasi di event ini.',
        );
      }

      if (dto.targetSquadId === null) {
        await manager.delete(OpenMatchSquadMember, {
          eventId,
          playerId: dto.playerId,
        });
        return;
      }

      const targetSquad = await manager.findOne(OpenMatchSquad, {
        where: { id: dto.targetSquadId, eventId },
        select: { id: true },
      });

      if (!targetSquad) {
        throw new NotFoundException('Squad tujuan tidak ditemukan.');
      }

      const existing = await manager.findOne(OpenMatchSquadMember, {
        where: { eventId, playerId: dto.playerId },
      });

      if (existing) {
        existing.squadId = targetSquad.id;
        await manager.save(OpenMatchSquadMember, existing);
      } else {
        const created = manager.create(OpenMatchSquadMember, {
          eventId,
          squadId: targetSquad.id,
          registrationId: reg.id,
          playerId: dto.playerId,
          position: reg.player?.position ?? null,
          isCaptain: false,
        });
        await manager.save(OpenMatchSquadMember, created);
      }
    });

    return this.getSquads(eventId);
  }

  async createQuickMatch(eventId: string, dto: CreateQuickMatchDto) {
    if (dto.homeSquadId === dto.awaySquadId) {
      throw new BadRequestException('Tim home dan away tidak boleh sama.');
    }

    return this.dataSource.transaction(async (manager) => {
      const event = await manager.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!event) {
        throw new NotFoundException('Event tidak ditemukan.');
      }

      const [squads, lastMatch] = await Promise.all([
        manager.find(OpenMatchSquad, {
          where: {
            id: In([dto.homeSquadId, dto.awaySquadId]),
            eventId,
          },
          relations: { members: true },
        }),
        manager.findOne(Match, {
          where: { eventId },
          order: { matchNumber: 'DESC' },
          select: { id: true, matchNumber: true },
        }),
      ]);

      const homeSquad = squads.find((s) => s.id === dto.homeSquadId);
      const awaySquad = squads.find((s) => s.id === dto.awaySquadId);

      if (!homeSquad || !awaySquad) {
        throw new NotFoundException('Salah satu atau kedua squad tidak ditemukan di event ini.');
      }

      const nextMatchNumber = (lastMatch?.matchNumber ?? 0) + 1;
      const duration = dto.matchDuration ?? event.defaultMatchDuration ?? 15;
      const kickoffTime = dto.kickoffTime ?? '19:00';

      const match = manager.create(Match, {
        eventId,
        mode: GameMode.SPARING,
        status: MatchStatus.SCHEDULED,
        matchNumber: nextMatchNumber,
        roundNumber: 1,
        roundLabel: dto.roundLabel ?? `QUICK MATCH #${nextMatchNumber}`,
        kickoffTime,
        startTime: kickoffTime,
        matchDuration: duration,
        bufferDuration: event.defaultBreakMinutes ?? 5,
        venueName: event.venueName ?? null,
        pitchName: event.pitchName ?? 'Lapangan 1',
        homeTeamId: null,
        awayTeamId: null,
        homeSquadId: homeSquad.id,
        awaySquadId: awaySquad.id,
        homeScore: 0,
        awayScore: 0,
      });

      const savedMatch = await manager.save(Match, match);

      // Bulk-copy anggota kedua squad ke match_lineups (Zero N+1)
      const lineupEntities = [
        ...(homeSquad.members ?? []).map((m) =>
          manager.create(MatchLineup, {
            matchId: savedMatch.id,
            teamId: null,
            squadId: homeSquad.id,
            playerId: m.playerId,
            position: m.position ?? PlayerPosition.MF,
            isCaptain: m.isCaptain,
          }),
        ),
        ...(awaySquad.members ?? []).map((m) =>
          manager.create(MatchLineup, {
            matchId: savedMatch.id,
            teamId: null,
            squadId: awaySquad.id,
            playerId: m.playerId,
            position: m.position ?? PlayerPosition.MF,
            isCaptain: m.isCaptain,
          }),
        ),
      ];

      if (lineupEntities.length > 0) {
        await manager.save(MatchLineup, lineupEntities);
      }

      return {
        id: savedMatch.id,
        matchNumber: savedMatch.matchNumber,
        roundLabel: savedMatch.roundLabel,
        kickoffTime: savedMatch.kickoffTime,
        homeSquadId: homeSquad.id,
        awaySquadId: awaySquad.id,
        homeSquadName: homeSquad.name,
        awaySquadName: awaySquad.name,
        homeScore: savedMatch.homeScore,
        awayScore: savedMatch.awayScore,
        status: savedMatch.status,
        lineupCount: lineupEntities.length,
      };
    });
  }

  async generateSchedule(eventId: string, dto: GenerateOpenMatchScheduleDto) {
    return this.dataSource.transaction(async (manager) => {
      const event = await manager.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!event) {
        throw new NotFoundException('Event tidak ditemukan.');
      }

      const squads = await manager.find(OpenMatchSquad, {
        where: { eventId },
        relations: { members: true },
        order: { sortOrder: 'ASC', createdAt: 'ASC' },
      });

      if (squads.length < 2) {
        throw new BadRequestException('Minimal dibutuhkan 2 squad untuk generate jadwal otomatis.');
      }

      if (dto.mode === OpenMatchScheduleMode.LEAGUE_KNOCKOUT && squads.length < 4) {
        throw new BadRequestException(
          'Mode Semi-FEO (League + Knockout) membutuhkan minimal 4 squad.',
        );
      }

      // Reset jadwal lama pada event ini
      await manager.delete(Match, { eventId });

      const rounds = Math.max(1, dto.rounds ?? 1);
      const pairs = this.buildRoundRobinSquadPairs(squads, rounds);

      if (dto.mode === OpenMatchScheduleMode.LEAGUE_KNOCKOUT) {
        const sfRound = pairs.length > 0 ? pairs[pairs.length - 1].roundNumber + 1 : 1;
        const sf1Num = pairs.length + 1;
        pairs.push(
          {
            roundNumber: sfRound,
            roundLabel: 'SEMIFINAL 1',
            home: null,
            away: null,
            homePlaceholder: 'Peringkat #1',
            awayPlaceholder: 'Peringkat #4',
          },
          {
            roundNumber: sfRound,
            roundLabel: 'SEMIFINAL 2',
            home: null,
            away: null,
            homePlaceholder: 'Peringkat #2',
            awayPlaceholder: 'Peringkat #3',
          },
        );
        const finalRound = sfRound + 1;
        if (dto.includeThirdPlace) {
          pairs.push({
            roundNumber: finalRound,
            roundLabel: 'PEREBUTAN JUARA 3',
            home: null,
            away: null,
            homePlaceholder: `Kalah Match #${sf1Num}`,
            awayPlaceholder: `Kalah Match #${sf1Num + 1}`,
          });
        }
        pairs.push({
          roundNumber: finalRound,
          roundLabel: 'FINAL',
          home: null,
          away: null,
          homePlaceholder: `Pemenang Match #${sf1Num}`,
          awayPlaceholder: `Pemenang Match #${sf1Num + 1}`,
        });
      }

      const startTimeStr = dto.startTime ?? '19:00';
      const [sh, sm] = startTimeStr.split(':').map((n) => parseInt(n, 10) || 0);
      const startMinutes = sh * 60 + sm;
      const matchDuration = dto.matchDurationMinutes ?? event.defaultMatchDuration ?? 15;
      const breakMinutes = dto.breakMinutes ?? event.defaultBreakMinutes ?? 5;
      const slotInterval = matchDuration + breakMinutes;

      const formatMins = (total: number) => {
        const normalized = ((total % 1440) + 1440) % 1440;
        const h = String(Math.floor(normalized / 60)).padStart(2, '0');
        const m = String(normalized % 60).padStart(2, '0');
        return `${h}:${m}`;
      };

      const matchesToSave = pairs.map((p, idx) =>
        manager.create(Match, {
          eventId,
          mode: GameMode.FUNGAME,
          status: MatchStatus.DRAFT,
          matchNumber: idx + 1,
          roundNumber: p.roundNumber,
          roundLabel: p.roundLabel,
          kickoffTime: formatMins(startMinutes + idx * slotInterval),
          startTime: startTimeStr,
          matchDuration,
          bufferDuration: breakMinutes,
          venueName: event.venueName ?? null,
          pitchName: event.pitchName ?? 'Lapangan 1',
          homeTeamId: null,
          awayTeamId: null,
          homeSquadId: p.home?.id ?? null,
          awaySquadId: p.away?.id ?? null,
          homePlaceholder: p.homePlaceholder ?? null,
          awayPlaceholder: p.awayPlaceholder ?? null,
          homeScore: 0,
          awayScore: 0,
        }),
      );

      const savedMatches = await manager.save(Match, matchesToSave);

      event.scheduleStatus = ScheduleStatus.DRAFT;
      await manager.save(Event, event);

      return {
        eventId,
        totalMatches: savedMatches.length,
        matches: savedMatches.map((m) => {
          const home = squads.find((s) => s.id === m.homeSquadId);
          const away = squads.find((s) => s.id === m.awaySquadId);
          return {
            id: m.id,
            matchNumber: m.matchNumber,
            roundNumber: m.roundNumber,
            roundLabel: m.roundLabel,
            kickoffTime: m.kickoffTime,
            homeSquadId: m.homeSquadId,
            awaySquadId: m.awaySquadId,
            homeTeam: home?.name ?? m.homePlaceholder ?? 'TBD',
            awayTeam: away?.name ?? m.awayPlaceholder ?? 'TBD',
            homeColor: home?.color ?? null,
            awayColor: away?.color ?? null,
            homeScore: m.homeScore,
            awayScore: m.awayScore,
            status: m.status,
          };
        }),
      };
    });
  }

  async getRecap(eventId: string) {
    const [squads, matches] = await Promise.all([
      this.squadRepo.find({
        where: { eventId },
        order: { sortOrder: 'ASC', createdAt: 'ASC' },
      }),
      this.dataSource.getRepository(Match).find({
        where: { eventId },
        order: { matchNumber: 'ASC' },
      }),
    ]);

    const table = new Map(
      squads.map((s) => [
        s.id,
        {
          squadId: s.id,
          name: s.name,
          color: s.color,
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          gf: 0,
          ga: 0,
          gd: 0,
          points: 0,
          isPlayingLive: false,
          form: [] as ('W' | 'D' | 'L')[],
        },
      ]),
    );

    for (const m of matches) {
      if (m.status !== MatchStatus.FINISHED && m.status !== MatchStatus.LIVE) {
        continue;
      }
      if (!m.homeSquadId || !m.awaySquadId) continue;

      const home = table.get(m.homeSquadId);
      const away = table.get(m.awaySquadId);
      if (!home || !away) continue;

      if (m.status === MatchStatus.LIVE) {
        home.isPlayingLive = true;
        away.isPlayingLive = true;
      }

      const hs = m.homeScore ?? 0;
      const as = m.awayScore ?? 0;

      home.played += 1;
      away.played += 1;
      home.gf += hs;
      home.ga += as;
      away.gf += as;
      away.ga += hs;

      if (hs > as) {
        home.won += 1;
        home.points += 3;
        away.lost += 1;
        if (m.status === MatchStatus.FINISHED) {
          home.form.push('W');
          away.form.push('L');
        }
      } else if (as > hs) {
        away.won += 1;
        away.points += 3;
        home.lost += 1;
        if (m.status === MatchStatus.FINISHED) {
          away.form.push('W');
          home.form.push('L');
        }
      } else {
        home.drawn += 1;
        away.drawn += 1;
        home.points += 1;
        away.points += 1;
        if (m.status === MatchStatus.FINISHED) {
          home.form.push('D');
          away.form.push('D');
        }
      }
    }

    const standings = Array.from(table.values())
      .map((row) => ({
        ...row,
        gd: row.gf - row.ga,
        form: row.form.slice(-5),
      }))
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.gd !== a.gd) return b.gd - a.gd;
        if (b.gf !== a.gf) return b.gf - a.gf;
        return a.name.localeCompare(b.name);
      })
      .map((row, idx) => ({ rank: idx + 1, ...row }));

    const finishedMatches = matches.filter((m) => m.status === MatchStatus.FINISHED).length;
    const hasLiveMatch = matches.some((m) => m.status === MatchStatus.LIVE);

    return {
      eventId,
      champion: standings.length > 0 && standings[0].played > 0 ? standings[0] : null,
      standings,
      totalMatches: matches.length,
      finishedMatches,
      hasLiveMatch,
    };
  }

  async publishSchedule(eventId: string, userId: string) {
    return this.dataSource.transaction(async (manager) => {
      const event = await this.assertEventOwner(eventId, userId, manager);

      await manager.update(
        Match,
        { eventId, status: MatchStatus.DRAFT },
        { status: MatchStatus.SCHEDULED },
      );

      event.scheduleStatus = ScheduleStatus.PUBLISHED;
      await manager.save(Event, event);

      return {
        eventId,
        scheduleStatus: 'PUBLISHED',
      };
    });
  }

  async updateSquad(
    eventId: string,
    squadId: string,
    userId: string,
    dto: UpdateOpenMatchSquadDto,
  ) {
    await this.assertEventOwner(eventId, userId);

    const squad = await this.squadRepo.findOne({
      where: { id: squadId, eventId },
      relations: {
        members: {
          player: true,
        },
      },
    });

    if (!squad) {
      throw new NotFoundException('Tim rompi tidak ditemukan.');
    }

    const trimmedName = dto.name.trim();
    if (!trimmedName) {
      throw new BadRequestException('Nama tim tidak boleh kosong.');
    }

    squad.name = trimmedName;
    if (dto.color !== undefined) {
      squad.color = dto.color;
    }

    const saved = await this.squadRepo.save(squad);

    return {
      id: saved.id,
      name: saved.name,
      color: saved.color,
      sortOrder: saved.sortOrder,
      members: (saved.members ?? []).map((m) => ({
        id: m.id,
        playerId: m.playerId,
        registrationId: m.registrationId,
        fullName: m.player?.fullName ?? 'Pemain',
        nickname: m.player?.nickname ?? null,
        avatarUrl: m.player?.avatarUrl ?? null,
        position: m.position ?? m.player?.position ?? null,
        isCaptain: m.isCaptain ?? false,
      })),
    };
  }

  private buildRoundRobinSquadPairs(squads: OpenMatchSquad[], rounds = 1) {
    type Pair = {
      roundNumber: number;
      roundLabel: string;
      home: OpenMatchSquad | null;
      away: OpenMatchSquad | null;
      homePlaceholder?: string | null;
      awayPlaceholder?: string | null;
    };

    const list: (OpenMatchSquad | null)[] = [...squads];
    if (list.length % 2 !== 0) list.push(null);

    const totalRounds = list.length - 1;
    const half = list.length / 2;
    const working = [...list];
    const firstLeg: Pair[] = [];

    for (let r = 0; r < totalRounds; r++) {
      for (let i = 0; i < half; i++) {
        const t1 = working[i];
        const t2 = working[working.length - 1 - i];
        if (!t1 || !t2) continue;

        const swap = r % 2 === 1;
        firstLeg.push({
          roundNumber: r + 1,
          roundLabel: rounds > 1 ? `LEG 1 • PUTARAN ${r + 1}` : `PUTARAN ${r + 1}`,
          home: swap ? t2 : t1,
          away: swap ? t1 : t2,
        });
      }
      const last = working.pop()!;
      working.splice(1, 0, last);
    }

    const result: Pair[] = [...firstLeg];
    for (let leg = 2; leg <= rounds; leg++) {
      const offset = totalRounds * (leg - 1);
      const swap = leg % 2 === 0;
      for (const p of firstLeg) {
        result.push({
          roundNumber: offset + p.roundNumber,
          roundLabel: `LEG ${leg} • PUTARAN ${p.roundNumber}`,
          home: swap ? p.away : p.home,
          away: swap ? p.home : p.away,
        });
      }
    }

    return result;
  }

  private async assertEventOwner(
    eventId: string,
    userId: string,
    manager?: EntityManager,
  ): Promise<Event> {
    const repo = manager ? manager.getRepository(Event) : this.dataSource.getRepository(Event);
    const event = await repo.findOne({
      where: { id: eventId },
      select: { id: true, createdById: true, isPremiumUnlocked: true }, // sesuaikan nama kolom owner (organizerId / userId / createdBy)
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    if (event.createdById !== userId) {
      throw new ForbiddenException('Anda tidak memiliki akses untuk mengelola event ini.');
    }

    return event;
  }
}
