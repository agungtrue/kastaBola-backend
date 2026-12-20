import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { Event } from '../organizers/entities/event.entity.js';
import { Match } from '../matches/entities/match.entity.js';
import { MatchLineup } from '../matches/entities/match-lineup.entity.js';
import { MatchEvent } from '../matches/entities/match-event.entity.js';
import { TeamPlayer } from '../players/entities/team_players.entity.js';
import { Player } from '../players/entities/player.entity.js';
import {
  CardType,
  MatchEventType,
  MatchStatus,
  PlayerPosition,
  TeamSide,
  EventStatus,
} from '../../common/enums/identity.enum.js';
import {
  CreateMatchEventDto,
  MatchPeriodAction,
  SaveMatchLineupsDto,
  UpdateMatchPeriodDto,
} from './dto/match-engine.dto.js';
import { StandingsService } from './standings.service.js';

@Injectable()
export class MatchEngineService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Event)
    private readonly eventRepo: Repository<Event>,
    @InjectRepository(Match)
    private readonly matchRepo: Repository<Match>,
    @InjectRepository(MatchLineup)
    private readonly lineupRepo: Repository<MatchLineup>,
    @InjectRepository(MatchEvent)
    private readonly matchEventRepo: Repository<MatchEvent>,
    @InjectRepository(TeamPlayer)
    private readonly teamPlayerRepo: Repository<TeamPlayer>,
    private readonly standingsService: StandingsService,
  ) {}

  private async assertEventOwner(
    eventId: string,
    userId: string,
    manager: EntityManager,
  ): Promise<Event> {
    const event = await manager.findOne(Event, {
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
        'Anda tidak memiliki akses untuk mengoperasikan Match Engine event ini.',
      );
    }
    return event;
  }

  /**
   * Ambil paket data lengkap untuk Field Controller:
   * Detail Match, Lineup (atau kandidat roster aktif jika belum diset), dan Timeline Events.
   */
  async getMatchEngineState(eventId: string, matchId: string) {
    const match = await this.matchRepo.findOne({
      where: { id: matchId, eventId },
      relations: {
        homeTeam: true,
        awayTeam: true,
      },
    });

    if (!match) {
      throw new NotFoundException('Pertandingan tidak ditemukan.');
    }

    const existingLineups = await this.lineupRepo.find({
      where: { matchId },
      relations: {
        player: true,
      },
      order: { createdAt: 'ASC' },
    });

    // Ambil nomor punggung dari roster tim aktif untuk ditampilkan di tombol pemain
    const teamIds = [match.homeTeamId, match.awayTeamId].filter((id): id is string => Boolean(id));
    const activeRoster =
      teamIds.length > 0
        ? await this.teamPlayerRepo.find({
            where: teamIds.map((teamId) => ({ teamId, isActive: true })),
            relations: {
              player: true,
            },
          })
        : [];

    const jerseyMap = new Map<string, number | null>();
    for (const tp of activeRoster) {
      jerseyMap.set(`${tp.teamId}:${tp.playerId}`, tp.number ?? null);
    }

    const events = await this.matchEventRepo.find({
      where: { matchId },
      relations: {
        scorer: true,
        assist: true,
        targetPlayer: true,
      },
      order: { minute: 'DESC', createdAt: 'DESC' },
    });

    const mapLineup = (l: MatchLineup) => ({
      id: l.id,
      teamId: l.teamId,
      playerId: l.playerId,
      playerName: l.player?.fullName ?? l.player?.nickname ?? 'Pemain',
      avatarUrl: l.player?.avatarUrl ?? null,
      jerseyNumber: l.jerseyNumber ?? jerseyMap.get(`${l.teamId}:${l.playerId}`) ?? null,
      position: l.position,
      isCaptain: l.isCaptain,
    });

    const mapRosterCandidate = (tp: TeamPlayer) => ({
      teamId: tp.teamId,
      playerId: tp.playerId,
      playerName: tp.player?.fullName ?? tp.player?.nickname ?? 'Pemain',
      avatarUrl: tp.player?.avatarUrl ?? null,
      jerseyNumber: tp.number ?? null,
      position: (tp.player?.position as PlayerPosition) ?? PlayerPosition.MF,
      isCaptain: false,
    });

    return {
      match: {
        id: match.id,
        eventId: match.eventId,
        matchNumber: match.matchNumber,
        round: match.roundLabel,
        status: match.status,
        isVerifiedStats: match.isVerifiedStats,
        currentPeriod: match.currentPeriod ?? 'NOT_STARTED',
        periodStartedAt: match.periodStartedAt ?? null,
        elapsedSecondsBeforePause: match.elapsedSecondsBeforePause ?? 0,
        homeTeamId: match.homeTeamId,
        homeTeamName: match.homeTeam?.name ?? 'Home',
        homeTeamLogo: match.homeTeam?.logoUrl ?? null,
        homeScore: match.homeScore ?? 0,
        awayTeamId: match.awayTeamId,
        awayTeamName: match.awayTeam?.name ?? 'Away',
        awayTeamLogo: match.awayTeam?.logoUrl ?? null,
        awayScore: match.awayScore ?? 0,
      },
      hasSavedLineup: existingLineups.length > 0,
      homeLineup: existingLineups.filter((l) => l.teamId === match.homeTeamId).map(mapLineup),
      awayLineup: existingLineups.filter((l) => l.teamId === match.awayTeamId).map(mapLineup),
      rosterCandidates: {
        home: activeRoster.filter((tp) => tp.teamId === match.homeTeamId).map(mapRosterCandidate),
        away: activeRoster.filter((tp) => tp.teamId === match.awayTeamId).map(mapRosterCandidate),
      },
      events: events.map((ev) => ({
        id: ev.id,
        teamSide: ev.teamSide,
        minute: ev.minute,
        type: ev.type,
        cardType: ev.cardType,
        scorerPlayerId: ev.scorerPlayerId,
        scorerName: ev.scorer?.nickname ?? ev.scorer?.fullName ?? null,
        assistPlayerId: ev.assistPlayerId,
        assistName: ev.assist?.nickname ?? ev.assist?.fullName ?? null,
        targetPlayerId: ev.targetPlayerId,
        targetName: ev.targetPlayer?.nickname ?? ev.targetPlayer?.fullName ?? null,
        createdAt: ev.createdAt,
      })),
    };
  }

  /**
   * Publik: Ambil detail pertandingan, lineup, dan kronologi kejadian (gol, assist, kartu, save, block).
   */
  /**
   * Publik: Ambil detail pertandingan, lineup, dan kronologi kejadian (gol, assist, kartu, save, block).
   */
  async getPublicMatchDetail(eventId: string, matchId: string) {
    const match = await this.matchRepo.findOne({
      where: { id: matchId, eventId },
      relations: {
        homeTeam: true,
        awayTeam: true,
      },
    });

    if (!match) {
      throw new NotFoundException('Pertandingan tidak ditemukan.');
    }

    const [lineups, events] = await Promise.all([
      this.lineupRepo.find({
        where: { matchId },
        relations: {
          player: true,
        },
        order: { createdAt: 'ASC' },
      }),
      this.matchEventRepo.find({
        where: { matchId },
        relations: {
          scorer: true,
          assist: true,
          targetPlayer: true,
        },
        order: { minute: 'ASC', createdAt: 'ASC' },
      }),
    ]);

    const getSlugOrId = (entity: unknown): string | null => {
      if (!entity || typeof entity !== 'object') return null;
      const record = entity as { slug?: string; publicSlug?: string; id?: string };
      return record.slug ?? record.publicSlug ?? record.id ?? null;
    };

    const matchRecord = match as unknown as {
      startTime?: string | null;
      matchTime?: string | null;
      time?: string | null;
    };
    const matchTime = matchRecord.startTime ?? matchRecord.matchTime ?? matchRecord.time ?? null;

    const mapLineup = (l: MatchLineup) => ({
      id: l.id,
      teamId: l.teamId,
      playerId: l.playerId,
      playerName: l.player?.nickname ?? l.player?.fullName ?? 'Pemain',
      playerSlug: getSlugOrId(l.player),
      avatarUrl: l.player?.avatarUrl ?? null,
      jerseyNumber: l.jerseyNumber ?? null,
      position: l.position,
      isCaptain: l.isCaptain,
    });

    return {
      match: {
        id: match.id,
        eventId: match.eventId,
        matchNumber: match.matchNumber,
        round: match.roundLabel,
        time: matchTime,
        pitch: match.pitchName ?? null,
        status: match.status,
        isVerifiedStats: match.isVerifiedStats,
        currentPeriod: match.currentPeriod ?? 'NOT_STARTED',
        homeTeamId: match.homeTeamId,
        homeTeamName: match.homeTeam?.name ?? match.homePlaceholder ?? 'TBD',
        homeTeamSlug: getSlugOrId(match.homeTeam),
        homeTeamLogo: match.homeTeam?.logoUrl ?? null,
        homeTeamType: match.homeTeam?.teamType ?? null,
        homeScore: match.homeScore ?? null,
        awayTeamId: match.awayTeamId,
        awayTeamName: match.awayTeam?.name ?? match.awayPlaceholder ?? 'TBD',
        awayTeamSlug: getSlugOrId(match.awayTeam),
        awayTeamLogo: match.awayTeam?.logoUrl ?? null,
        awayTeamType: match.awayTeam?.teamType ?? null,
        awayScore: match.awayScore ?? null,
      },
      homeLineup: lineups.filter((l) => l.teamId === match.homeTeamId).map(mapLineup),
      awayLineup: lineups.filter((l) => l.teamId === match.awayTeamId).map(mapLineup),
      events: events.map((ev) => ({
        id: ev.id,
        teamSide: ev.teamSide,
        minute: ev.minute,
        type: ev.type,
        cardType: ev.cardType,
        scorerPlayerId: ev.scorerPlayerId,
        scorerName: ev.scorer?.nickname ?? ev.scorer?.fullName ?? null,
        scorerSlug: getSlugOrId(ev.scorer),
        assistPlayerId: ev.assistPlayerId,
        assistName: ev.assist?.nickname ?? ev.assist?.fullName ?? null,
        assistSlug: getSlugOrId(ev.assist),
        targetPlayerId: ev.targetPlayerId,
        targetName: ev.targetPlayer?.nickname ?? ev.targetPlayer?.fullName ?? null,
        targetSlug: getSlugOrId(ev.targetPlayer),
      })),
    };
  }

  /**
   * Simpan susunan pemain yang hadir di lapangan sebelum / saat pertandingan.
   */
  async saveMatchLineups(
    eventId: string,
    matchId: string,
    userId: string,
    dto: SaveMatchLineupsDto,
  ) {
    await this.dataSource.transaction(async (manager) => {
      await this.assertEventOwner(eventId, userId, manager);

      // Validasi status fitur premium pada event (return 403 jika belum aktif)
      const event = await manager.findOne(Event, {
        where: { id: eventId },
        select: { id: true, isPremiumUnlocked: true },
      });
      if (!event) {
        throw new NotFoundException('Event tidak ditemukan.');
      }
      if (!event.isPremiumUnlocked) {
        throw new ForbiddenException(
          'Fitur lineup pertandingan hanya tersedia pada event dengan mode statistik pro (premium).',
        );
      }

      const match = await manager.findOne(Match, {
        where: { id: matchId, eventId },
      });
      if (!match) {
        throw new NotFoundException('Pertandingan tidak ditemukan.');
      }

      const validTeamIds = new Set([match.homeTeamId, match.awayTeamId].filter(Boolean));
      const seenPlayerIds = new Set<string>();
      const duplicatePlayerIds = new Set<string>();

      for (const item of dto.lineups) {
        if (!validTeamIds.has(item.teamId)) {
          throw new BadRequestException(
            'Terdapat pemain dari tim yang tidak bertanding di laga ini.',
          );
        }

        if (seenPlayerIds.has(item.playerId)) {
          duplicatePlayerIds.add(item.playerId);
        } else {
          seenPlayerIds.add(item.playerId);
        }
      }

      if (duplicatePlayerIds.size > 0) {
        const duplicatePlayers = await manager.find(Player, {
          where: { id: In([...duplicatePlayerIds]) },
          select: { id: true, fullName: true, nickname: true },
        });
        const names = duplicatePlayers.map((p) => p.nickname || p.fullName).join(', ');

        throw new BadRequestException(
          `Pemain berikut terdaftar di kedua tim sekaligus: ${names || 'pemain duplikat'}. Satu pemain hanya boleh masuk ke salah satu tim dalam satu pertandingan.`,
        );
      }

      await manager.delete(MatchLineup, { matchId });

      const rows = dto.lineups.map((item) =>
        manager.create(MatchLineup, {
          matchId,
          teamId: item.teamId,
          playerId: item.playerId,
          jerseyNumber: item.jerseyNumber ?? null,
          position: item.position,
          isCaptain: item.isCaptain ?? false,
        }),
      );

      await manager.save(MatchLineup, rows);
    });

    return this.getMatchEngineState(eventId, matchId);
  }

  /**
   * Kontrol fase waktu pertandingan (Kick-off 1H -> Half Time -> 2H -> Full Time).
   */
  async updateMatchPeriod(
    eventId: string,
    matchId: string,
    userId: string,
    dto: UpdateMatchPeriodDto,
  ) {
    await this.dataSource.transaction(async (manager) => {
      const event = await this.assertEventOwner(eventId, userId, manager);

      if (!event.isPremiumUnlocked) {
        throw new ForbiddenException(
          'Fitur Match Engine (kontrol periode pertandingan) hanya tersedia pada event dengan mode statistik pro (premium).',
        );
      }

      const match = await manager.findOne(Match, {
        where: { id: matchId, eventId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!match) {
        throw new NotFoundException('Pertandingan tidak ditemukan.');
      }

      if (!match.homeTeamId || !match.awayTeamId) {
        throw new BadRequestException('Tim bertanding belum lengkap (masih TBD).');
      }

      const isKnockout = this.standingsService.isKnockoutMatch(match.roundLabel);
      const now = new Date();

      switch (dto.action) {
        case MatchPeriodAction.START_1H:
          match.status = MatchStatus.LIVE;
          match.isVerifiedStats = true;
          match.currentPeriod = '1H';
          match.periodStartedAt = now;
          match.elapsedSecondsBeforePause = 0;
          match.homeScore = match.homeScore ?? 0;
          match.awayScore = match.awayScore ?? 0;
          break;

        case MatchPeriodAction.HALF_TIME: {
          if (match.periodStartedAt) {
            const diffSec = Math.max(
              0,
              Math.floor((now.getTime() - match.periodStartedAt.getTime()) / 1000),
            );
            match.elapsedSecondsBeforePause = (match.elapsedSecondsBeforePause ?? 0) + diffSec;
          }
          match.currentPeriod = 'HT';
          match.periodStartedAt = null;
          break;
        }

        case MatchPeriodAction.START_2H:
          match.status = MatchStatus.LIVE;
          match.isVerifiedStats = true;
          match.currentPeriod = '2H';
          match.periodStartedAt = now;
          break;

        case MatchPeriodAction.FULL_TIME: {
          const finalHomeScore = match.homeScore ?? 0;
          const finalAwayScore = match.awayScore ?? 0;

          if (isKnockout && finalHomeScore === finalAwayScore) {
            throw new BadRequestException(
              'Skor babak gugur masih imbang. Selesaikan lewat adu penalti di menu Skor Cepat.',
            );
          }

          match.status = MatchStatus.FINISHED;
          match.isVerifiedStats = true;
          match.currentPeriod = 'FT';
          match.periodStartedAt = null;
          match.homeScore = finalHomeScore;
          match.awayScore = finalAwayScore;
          break;
        }
      }

      await manager.save(Match, match);

      // Update klasemen live / final atau teruskan pemenang babak gugur otomatis
      if (!isKnockout) {
        await this.standingsService.recalculateStandings(eventId, manager);
      } else if (match.status === MatchStatus.FINISHED) {
        await this.standingsService.advanceKnockoutWinner(eventId, match, undefined, manager);
      }

      // Sinkronkan status Event induk (PUBLISHED -> LIVE -> COMPLETED)
      await this.standingsService.syncParentEventStatus(event, match.status, manager);

    });

    return this.getMatchEngineState(eventId, matchId);
  }

  /**
   * Mencatat 1 aksi pertandingan (Goal + Assist, Own Goal, Save, Block, Card).
   */
  async recordMatchEvent(
    eventId: string,
    matchId: string,
    userId: string,
    dto: CreateMatchEventDto,
  ) {
    await this.dataSource.transaction(async (manager) => {
      const event = await this.assertEventOwner(eventId, userId, manager);

      if (!event.isPremiumUnlocked) {
        throw new ForbiddenException(
          'Fitur Match Engine (kontrol periode pertandingan) hanya tersedia pada event dengan mode statistik pro (premium).',
        );
      }

      const match = await manager.findOne(Match, {
        where: { id: matchId, eventId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!match) {
        throw new NotFoundException('Pertandingan tidak ditemukan.');
      }

      if (dto.type === MatchEventType.CARD && !dto.cardType) {
        throw new BadRequestException('Pilih jenis kartu (YELLOW atau RED) untuk kejadian kartu.');
      }

      const isGoalOrOwnGoal =
        dto.type === MatchEventType.GOAL || dto.type === MatchEventType.OWN_GOAL;

      if (
        dto.type === MatchEventType.GOAL &&
        dto.assistPlayerId &&
        dto.assistPlayerId === dto.playerId
      ) {
        throw new BadRequestException(
          'Pencetak gol dan pemberi assist tidak boleh pemain yang sama.',
        );
      }

      const eventLog = manager.create(MatchEvent, {
        matchId,
        teamSide: dto.teamSide,
        minute: dto.minute,
        type: dto.type,
        cardType: dto.type === MatchEventType.CARD ? (dto.cardType ?? CardType.YELLOW) : null,
        scorerPlayerId: isGoalOrOwnGoal ? (dto.playerId ?? null) : null,
        assistPlayerId: dto.type === MatchEventType.GOAL ? (dto.assistPlayerId ?? null) : null,
        targetPlayerId: !isGoalOrOwnGoal ? (dto.playerId ?? null) : null,
      });

      await manager.save(MatchEvent, eventLog);

      if (match.status === MatchStatus.SCHEDULED) {
        match.status = MatchStatus.LIVE;
        match.currentPeriod = '1H';
        match.periodStartedAt = new Date();
      }
      match.isVerifiedStats = true;

      await this.syncScoreFromEvents(eventId, match, manager);

      // Sinkronkan status Event induk jika laga otomatis dimulai lewat 1-tap event
      await this.standingsService.syncParentEventStatus(event, match.status, manager);

    });

    return this.getMatchEngineState(eventId, matchId);
  }

  /**
   * 1-Tap Undo: Hapus kejadian terbaru pada pertandingan ini.
   */
  async undoLastMatchEvent(eventId: string, matchId: string, userId: string) {
    await this.dataSource.transaction(async (manager) => {
      await this.assertEventOwner(eventId, userId, manager);

      const match = await manager.findOne(Match, {
        where: { id: matchId, eventId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!match) {
        throw new NotFoundException('Pertandingan tidak ditemukan.');
      }

      const lastEvent = await manager.findOne(MatchEvent, {
        where: { matchId },
        order: { createdAt: 'DESC' },
      });

      if (!lastEvent) {
        throw new BadRequestException('Tidak ada kejadian untuk di-undo.');
      }

      await manager.remove(MatchEvent, lastEvent);
      await this.syncScoreFromEvents(eventId, match, manager);
    });

    return this.getMatchEngineState(eventId, matchId);
  }

  /**
   * Hapus 1 log kejadian spesifik dari timeline pertandingan.
   */
  async deleteMatchEvent(eventId: string, matchId: string, eventLogId: string, userId: string) {
    await this.dataSource.transaction(async (manager) => {
      await this.assertEventOwner(eventId, userId, manager);

      const match = await manager.findOne(Match, {
        where: { id: matchId, eventId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!match) {
        throw new NotFoundException('Pertandingan tidak ditemukan.');
      }

      const targetEvent = await manager.findOne(MatchEvent, {
        where: { id: eventLogId, matchId },
      });
      if (!targetEvent) {
        throw new NotFoundException('Log kejadian tidak ditemukan.');
      }

      await manager.remove(MatchEvent, targetEvent);
      await this.syncScoreFromEvents(eventId, match, manager);
    });

    return this.getMatchEngineState(eventId, matchId);
  }

  /**
   * Hitung ulang skor pertandingan secara idempoten dari seluruh MatchEvent,
   * lalu sinkronkan klasemen otomatis.
   */
  private async syncScoreFromEvents(
    eventId: string,
    match: Match,
    manager: EntityManager,
  ): Promise<void> {
    const allEvents = await manager.find(MatchEvent, {
      where: { matchId: match.id },
    });

    let homeScore = 0;
    let awayScore = 0;

    for (const ev of allEvents) {
      if (ev.type === MatchEventType.GOAL) {
        if (ev.teamSide === TeamSide.HOME) homeScore += 1;
        else awayScore += 1;
      } else if (ev.type === MatchEventType.OWN_GOAL) {
        // Gol bunuh diri menambah skor lawan
        if (ev.teamSide === TeamSide.HOME) awayScore += 1;
        else homeScore += 1;
      }
    }

    match.homeScore = homeScore;
    match.awayScore = awayScore;
    await manager.save(Match, match);

    if (!this.standingsService.isKnockoutMatch(match.roundLabel)) {
      await this.standingsService.recalculateStandings(eventId, manager);
    } else if (match.status === MatchStatus.FINISHED) {
      await this.standingsService.advanceKnockoutWinner(eventId, match, undefined, manager);
    }
  }
}
