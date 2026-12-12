import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, Brackets } from 'typeorm';
import { Team, TeamType } from './entities/team.entity.js';
import { randomBytes } from 'crypto';
import { CreateTeamDto } from './dto/create-team.dto.js';
import { generateSlug } from '../../common/utils/slug.util.js';
import {
  MatchStatus,
  MatchEventType,
  PlayerPosition,
  TeamPlayerRole,
  TeamPlayerStatus,
  EventStatus,
  ScheduleStatus,
} from '../../common/enums/identity.enum.js';
import { TeamPlayer } from '../players/entities/team_players.entity.js';
import { Player } from '../players/entities/player.entity.js';
import { Match } from '../matches/entities/match.entity.js';
import { SearchTeamsForEoDto } from './dto/search-teams-for-eo.dto.js';
import { AddCustomTeamRosterDto } from './dto/manage-custom-roster.dto.js';
import {
  EventRegistration,
  RegistrationStatus,
} from '../organizers/entities/event-registration.entity.js';
import { UpdateTeamDto } from './dto/update-team.dto.js';

@Injectable()
export class TeamsService {
  constructor(
    @InjectRepository(Team)
    private readonly teamRepository: Repository<Team>,
    @InjectRepository(TeamPlayer)
    private readonly teamPlayerRepository: Repository<TeamPlayer>,
    @InjectRepository(Player)
    private readonly playerRepository: Repository<Player>,
    @InjectRepository(EventRegistration)
    private readonly registrationRepository: Repository<EventRegistration>,
    @InjectRepository(Match)
    private readonly matchRepository: Repository<Match>,
  ) {}

  // 1. POST /api/teams -> Buat profil tim baru
  async createTeam(dto: CreateTeamDto, customerId: string): Promise<Team> {
    let baseSlug = generateSlug(dto.name);
    let publicSlug = baseSlug;
    let counter = 1;

    // Handle slug collision (e.g., bingung-fc, bingung-fc-1)
    while (await this.teamRepository.findOne({ where: { publicSlug } })) {
      publicSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    const team = this.teamRepository.create({
      ...dto,
      publicSlug,
      shortCode: dto.shortCode.toUpperCase(),
      eloRating: 1600,
      createdById: customerId,
    });

    return await this.teamRepository.save(team);
  }

  async findBySlug(slug: string) {
    const team = await this.teamRepository.findOne({
      where: { publicSlug: slug },
      relations: {
        teamPlayers: {
          player: true,
        },
      },
    });

    if (!team) {
      throw new NotFoundException(`Tim dengan slug '${slug}' tidak ditemukan`);
    }

    const validEventCondition = `(
  m.eventId IS NULL 
  OR (
    ev.id IS NOT NULL 
    AND ev.status NOT IN (:...invalidEventStatuses)
    AND ev.scheduleStatus = :publishedScheduleStatus
  )
)`;

    const commonFilterParams = {
      teamId: team.id,
      status: MatchStatus.FINISHED,
      invalidEventStatuses: [EventStatus.CANCELLED, EventStatus.DRAFT],
      publishedScheduleStatus: ScheduleStatus.PUBLISHED,
    };

    // (menggantikan Cartesian JOIN + 50+ query N+1)
    const [finishedMatches, lineupStatsRaw, goalStatsRaw, assistStatsRaw] = await Promise.all([
      // A. Match selesai milik tim ini (hanya kolom yang dibutuhkan untuk form & summary)
      this.teamRepository.manager
        .createQueryBuilder('Match', 'm')
        .leftJoin('m.event', 'ev')
        .select([
          'm.id AS id',
          'm.homeTeamId AS "homeTeamId"',
          'm.awayTeamId AS "awayTeamId"',
          'm.homeScore AS "homeScore"',
          'm.awayScore AS "awayScore"',
          'm.matchNumber AS "matchNumber"',
          'm.kickoffTime AS "kickoffTime"',
          'm.startTime AS "startTime"',
          'm.createdAt AS "createdAt"',
          'm.updatedAt AS "updatedAt"',
          'ev.eventDate AS "eventDate"',
        ])
        .where('(m.homeTeamId = :teamId OR m.awayTeamId = :teamId)', commonFilterParams)
        .andWhere('m.status = :status', commonFilterParams)
        .andWhere(validEventCondition, commonFilterParams)
        .getRawMany(),

      // B. Agregasi penampilan, clean sheet, & kebobolan pemain
      this.teamRepository.manager
        .createQueryBuilder('MatchLineup', 'lineup')
        .innerJoin('lineup.match', 'm')
        .leftJoin('m.event', 'ev')
        .select('lineup.playerId', 'playerId')
        .addSelect('COUNT(DISTINCT m.id)', 'matchesPlayed')
        .addSelect(
          `SUM(CASE WHEN (CASE WHEN m.home_team_id = :teamId THEN m.away_score ELSE m.home_score END) = 0 THEN 1 ELSE 0 END)`,
          'cleanSheetsCount',
        )
        .addSelect(
          `SUM(CASE WHEN m.home_team_id = :teamId THEN m.away_score ELSE m.home_score END)`,
          'goalsConcededCount',
        )
        .where('(m.homeTeamId = :teamId OR m.awayTeamId = :teamId)', commonFilterParams)
        .andWhere('m.status = :status', commonFilterParams)
        .andWhere(validEventCondition, commonFilterParams)
        .groupBy('lineup.playerId')
        .getRawMany(),

      // C. Agregasi total GOL pemain
      this.teamRepository.manager
        .createQueryBuilder('MatchEvent', 'event')
        .innerJoin('event.match', 'm')
        .leftJoin('m.event', 'ev')
        .select('event.scorerPlayerId', 'playerId')
        .addSelect('COUNT(event.id)', 'goalsCount')
        .where('(m.homeTeamId = :teamId OR m.awayTeamId = :teamId)', commonFilterParams)
        .andWhere('m.status = :status', commonFilterParams)
        .andWhere(validEventCondition, commonFilterParams)
        .andWhere("event.type = 'GOAL'")
        .andWhere('event.scorerPlayerId IS NOT NULL')
        .groupBy('event.scorerPlayerId')
        .getRawMany(),

      // D. Agregasi total ASSIST pemain
      this.teamRepository.manager
        .createQueryBuilder('MatchEvent', 'event')
        .innerJoin('event.match', 'm')
        .leftJoin('m.event', 'ev')
        .select('event.assistPlayerId', 'playerId')
        .addSelect('COUNT(event.id)', 'assistsCount')
        .where('(m.homeTeamId = :teamId OR m.awayTeamId = :teamId)', commonFilterParams)
        .andWhere('m.status = :status', commonFilterParams)
        .andWhere(validEventCondition, commonFilterParams)
        .andWhere("event.type = 'GOAL'")
        .andWhere('event.assistPlayerId IS NOT NULL')
        .groupBy('event.assistPlayerId')
        .getRawMany(),
    ]);

    // 3. Sorting & kalkulasi W/D/L + recentForm (identik dengan logika existing)
    const allMatches = finishedMatches.sort((a, b) => {
      const timeA = new Date(a.eventDate ?? a.createdAt).getTime();
      const timeB = new Date(b.eventDate ?? b.createdAt).getTime();
      if (timeB !== timeA) return timeB - timeA;

      // Tie-breaker 1: Nomor pertandingan dalam event
      const matchNumA = Number(a.matchNumber ?? 0);
      const matchNumB = Number(b.matchNumber ?? 0);
      if (matchNumB !== matchNumA) return matchNumB - matchNumA;

      // Tie-breaker 2: Jam kickoff pertandingan (kolom kickoffTime / startTime)
      const kickA = String(a.kickoffTime ?? a.startTime ?? '');
      const kickB = String(b.kickoffTime ?? b.startTime ?? '');
      if (kickB !== kickA) return kickB.localeCompare(kickA);

      // Tie-breaker 3: Waktu update/createdAt terbaru
      const updatedA = new Date(a.updatedAt ?? a.createdAt).getTime();
      const updatedB = new Date(b.updatedAt ?? b.createdAt).getTime();
      return updatedB - updatedA;
    });

    let wins = 0;
    let draws = 0;
    let losses = 0;
    let goalsFor = 0;
    let goalsAgainst = 0;
    let cleanSheets = 0;
    const recentForm: ('W' | 'D' | 'L')[] = [];

    allMatches.forEach((match, idx) => {
      const isHome = match.homeTeamId === team.id;
      const myScore = isHome ? Number(match.homeScore) : Number(match.awayScore);
      const opponentScore = isHome ? Number(match.awayScore) : Number(match.homeScore);

      goalsFor += myScore;
      goalsAgainst += opponentScore;
      if (opponentScore === 0) cleanSheets++;

      let outcome: 'W' | 'D' | 'L';
      if (myScore > opponentScore) {
        wins++;
        outcome = 'W';
      } else if (myScore === opponentScore) {
        draws++;
        outcome = 'D';
      } else {
        losses++;
        outcome = 'L';
      }

      if (idx < 5) {
        recentForm.push(outcome);
      }
    });

    const totalMatches = allMatches.length;
    const winRate = totalMatches > 0 ? Number(((wins / totalMatches) * 100).toFixed(1)) : 0.0;

    // 4. Lookup statistik di memori dalam O(1) menggunakan Map (tanpa query ulang)
    const lineupMap = new Map(
      lineupStatsRaw.map((row) => [
        row.playerId,
        {
          matchesPlayed: Number(row.matchesPlayed ?? 0),
          cleanSheetsCount: Number(row.cleanSheetsCount ?? 0),
          goalsConcededCount: Number(row.goalsConcededCount ?? 0),
        },
      ]),
    );
    const goalsMap = new Map(
      goalStatsRaw.map((row) => [row.playerId, Number(row.goalsCount ?? 0)]),
    );
    const assistsMap = new Map(
      assistStatsRaw.map((row) => [row.playerId, Number(row.assistsCount ?? 0)]),
    );

    const rosterMembers = (team.teamPlayers || []).filter(
      (tp) =>
        tp.status !== TeamPlayerStatus.PENDING_PLAYER &&
        tp.status !== TeamPlayerStatus.PENDING_TEAM,
    );

    const playersWithStats = rosterMembers.map((tp) => {
      const player = tp.player;
      const lineupStat = lineupMap.get(player.id) ?? {
        matchesPlayed: 0,
        cleanSheetsCount: 0,
        goalsConcededCount: 0,
      };
      const goalsCount = goalsMap.get(player.id) ?? 0;
      const assistsCount = assistsMap.get(player.id) ?? 0;

      const isDefenderOrGk =
        player.position === PlayerPosition.GK || player.position === PlayerPosition.DF;
      const cleanSheetsCount = isDefenderOrGk ? lineupStat.cleanSheetsCount : 0;
      const goalsConcededCount = isDefenderOrGk ? lineupStat.goalsConcededCount : 0;

      const rating = this.calculateKprRating(
        player.position,
        lineupStat.matchesPlayed,
        goalsCount,
        assistsCount,
        cleanSheetsCount,
        goalsConcededCount,
      );

      return {
        id: player.id,
        teamPlayerId: tp.id,
        fullName: player.fullName,
        nickname: player.nickname,
        avatarUrl: player.avatarUrl,
        position: player.position,
        dominantFoot: player.dominantFoot,
        number: tp.number,
        role: tp.role,
        isCaptain: tp.role === TeamPlayerRole.CAPTAIN,
        isActive: tp.isActive,
        createdAt: tp.createdAt,
        matchesPlayed: lineupStat.matchesPlayed,
        goalsCount,
        assistsCount,
        cleanSheetsCount,
        goalsConcededCount,
        rating,
      };
    });

    const topPerformers = [...playersWithStats]
      .filter((p) => p.isActive)
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 3);

    return {
      team: {
        id: team.id,
        name: team.name,
        shortCode: team.shortCode,
        logoUrl: team.logoUrl,
        bannerUrl: team.bannerUrl,
        homeground: team.homeground,
        eloRating: team.eloRating,
        publicSlug: team.publicSlug,
        establishedYear: team.establishedYear,
        captainPhone: team.captainPhone,
        isVerified: team.isVerified,
        createdById: team.createdById,
        teamType: team.teamType,
        openRecruitment: team.openRecruitment,
        openSparring: team.openSparring,
      },
      recentForm,
      statsSummary: {
        totalMatches,
        winRate,
        wins,
        draws,
        losses,
        goalsFor,
        goalsAgainst,
        goalDifference: goalsFor - goalsAgainst,
        cleanSheets,
      },
      topPerformers,
      players: playersWithStats.sort((a, b) => (a.number || 99) - (b.number || 99)),
    };
  }

  async getMyTeams(customerId: string): Promise<Team[]> {
    if (!customerId) {
      return [];
    }

    const player = await this.playerRepository.findOne({
      where: { customerId },
      select: { id: true, primaryTeamId: true },
    });

    let joinedTeamIds: string[] = [];

    if (player) {
      const activeTeamPlayers = await this.teamPlayerRepository.find({
        where: {
          playerId: player.id,
          isActive: true,
        },
        select: {
          teamId: true,
        },
      });

      joinedTeamIds = activeTeamPlayers.map((tp) => tp.teamId);
    }

    const qb = this.teamRepository
      .createQueryBuilder('team')
      .loadRelationIdAndMap('team.playerCount', 'team.teamPlayers', 'teamPlayer', (subQb) =>
        subQb.where('teamPlayer.isActive = :isActive', { isActive: true }),
      )
      .where('team.teamType = :type', { type: TeamType.OFFICIAL })
      .orderBy('team.createdAt', 'DESC');

    if (joinedTeamIds.length > 0) {
      qb.andWhere('(team.createdById = :customerId OR team.id IN (:...teamIds))', {
        customerId,
        teamIds: joinedTeamIds,
      });
    } else {
      qb.andWhere('team.createdById = :customerId', { customerId });
    }

    const teams = await qb.getMany();

    if (player?.primaryTeamId) {
      teams.sort((a, b) => {
        if (a.id === player.primaryTeamId) return -1;
        if (b.id === player.primaryTeamId) return 1;
        return 0;
      });
    }

    return teams;
  }

  async findPublicTeams(search?: string) {
    const qb = this.teamRepository
      .createQueryBuilder('team')
      .where('team.teamType = :official', { official: TeamType.OFFICIAL })
      .orderBy('team.createdAt', 'DESC');

    if (search?.trim()) {
      qb.andWhere('LOWER(team.name) LIKE :q', {
        q: `%${search.trim().toLowerCase()}%`,
      });
    }

    return qb.getMany();
  }

  /**
   * Pencarian tim untuk EO saat Manual Add:
   * - Menampilkan semua tim OFFICIAL
   * - Menampilkan tim CUSTOM_TEMP yang pernah dibuat oleh EO ini sendiri
   * - Menandai tim yang sudah terdaftar di eventId aktif
   */
  async searchTeamsForEo(eoCustomerId: string, dto: SearchTeamsForEoDto) {
    const keyword = `%${dto.q.trim().toLowerCase()}%`;

    const teams = await this.teamRepository
      .createQueryBuilder('team')
      .where('LOWER(team.name) LIKE :keyword', { keyword })
      .andWhere(
        new Brackets((qb) => {
          qb.where('team.teamType = :official', {
            official: TeamType.OFFICIAL,
          }).orWhere('(team.teamType = :custom AND team.createdById = :eoCustomerId)', {
            custom: TeamType.CUSTOM_TEMP,
            eoCustomerId,
          });
        }),
      )
      .orderBy('team.teamType', 'ASC') // OFFICIAL tampil di atas
      .addOrderBy('team.name', 'ASC')
      .take(dto.limit ?? 10)
      .getMany();

    if (teams.length === 0) return [];

    // Cek apakah tim-tim tersebut sudah terdaftar di event terkait
    const registeredMap = new Map<string, RegistrationStatus>();
    if (dto.eventId) {
      const teamIds = teams.map((t) => t.id);
      const existingRegs = await this.registrationRepository.find({
        where: {
          eventId: dto.eventId,
          teamId: In(teamIds),
          status: In([RegistrationStatus.PENDING, RegistrationStatus.CONFIRMED]),
        },
        select: { teamId: true, status: true },
      });

      for (const reg of existingRegs) {
        if (reg.teamId) {
          registeredMap.set(reg.teamId, reg.status);
        }
      }
    }

    return teams.map((team) => ({
      id: team.id,
      name: team.name,
      slug: team.publicSlug,
      logoUrl: team.logoUrl,
      teamType: team.teamType,
      isCustom: team.teamType === TeamType.CUSTOM_TEMP,
      captainName: team.captainName ?? 'Kapten',
      captainPhone: team.captainPhone ?? null,
      isAlreadyRegistered: registeredMap.has(team.id),
      registrationStatus: registeredMap.get(team.id) ?? null,
    }));
  }

  /**
   * Cari akun Player KastaBola untuk dimasukkan ke roster tim custom
   */
  async searchPlayersForRoster(query: string) {
    if (!query || query.trim().length < 2) return [];
    const keyword = `%${query.trim().toLowerCase()}%`;

    const players = await this.playerRepository
      .createQueryBuilder('player')
      .where('LOWER(player.fullName) LIKE :keyword OR LOWER(player.nickname) LIKE :keyword', {
        keyword,
      })
      .orderBy('player.fullName', 'ASC')
      .take(15)
      .getMany();

    return players.map((p) => ({
      id: p.id,
      fullName: p.fullName,
      nickname: p.nickname,
      avatarUrl: p.avatarUrl,
      preferredPosition: p.position,
      // mmr: p.mmr,
    }));
  }

  /**
   * Ambil daftar pemain aktif pada suatu tim (Official maupun Custom Temp)
   */
  async getTeamRoster(teamId: string) {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new NotFoundException('Tim tidak ditemukan.');
    }

    const roster = await this.teamPlayerRepository.find({
      where: { teamId, isActive: true },
      relations: {
        player: true,
      },
      order: { createdAt: 'ASC' },
    });

    return roster.map((tp) => ({
      id: tp.id,
      playerId: tp.playerId,
      fullName: tp.player?.fullName ?? 'Pemain',
      nickname: tp.player?.nickname ?? null,
      avatarUrl: tp.player?.avatarUrl ?? null,
      preferredPosition: tp.player.position ?? null,
      jerseyNumber: tp.number ?? null,
      // mmr: tp.player?.mmr ?? 1000,
    }));
  }

  async addPlayerToCustomTeam(eoCustomerId: string, teamId: string, dto: AddCustomTeamRosterDto) {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new NotFoundException('Tim tidak ditemukan.');
    }

    if (team.teamType !== TeamType.CUSTOM_TEMP) {
      throw new BadRequestException('Roster tim resmi dikelola oleh kapten tim bersangkutan.');
    }

    if (team.createdById !== eoCustomerId) {
      throw new ForbiddenException('Anda tidak memiliki akses mengubah roster tim custom ini.');
    }

    const player = await this.playerRepository.findOne({
      where: { id: dto.playerId },
    });
    if (!player) {
      throw new NotFoundException('Data pemain tidak ditemukan.');
    }

    const existing = await this.teamPlayerRepository.findOne({
      where: { teamId, playerId: dto.playerId },
    });

    if (existing) {
      if (existing.isActive) {
        throw new ConflictException('Pemain sudah terdaftar di tim ini.');
      }
      existing.isActive = true;
      existing.number = Number(dto.jerseyNumber) ?? Number(existing.number);
      // existing.position = dto.position ?? existing.position;
      await this.teamPlayerRepository.save(existing);
    } else {
      const newMember = this.teamPlayerRepository.create({
        teamId,
        playerId: dto.playerId,
        number: Number(dto.jerseyNumber) ?? null,
        // position: dto.position ?? player.position ?? null,
        isActive: true,
      });
      await this.teamPlayerRepository.save(newMember);
    }

    return this.getTeamRoster(teamId);
  }

  async removePlayerFromCustomTeam(eoCustomerId: string, teamId: string, playerId: string) {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new NotFoundException('Tim tidak ditemukan.');
    }

    if (team.teamType !== TeamType.CUSTOM_TEMP || team.createdById !== eoCustomerId) {
      throw new ForbiddenException('Tidak memiliki izin mengubah roster tim ini.');
    }

    const member = await this.teamPlayerRepository.findOne({
      where: { teamId, playerId, isActive: true },
    });

    if (!member) {
      throw new NotFoundException('Pemain tidak ditemukan di roster tim ini.');
    }

    member.isActive = false;
    await this.teamPlayerRepository.save(member);

    return this.getTeamRoster(teamId);
  }

  // PATCH /api/teams/:teamId -> Update profil & media (logo/banner) tim
  async updateTeam(teamId: string, customerId: string, dto: UpdateTeamDto): Promise<Team> {
    const team = await this.teamRepository.findOne({
      where: { id: teamId },
    });

    if (!team) {
      throw new NotFoundException('Tim tidak ditemukan.');
    }

    // Validasi hak akses: pembuat tim (createdById), ownerId, atau kapten aktif di roster
    const isDirectOwner = team.createdById === customerId || team.ownerId === customerId;

    let isCaptainInRoster = false;
    if (!isDirectOwner) {
      const player = await this.playerRepository.findOne({
        where: { customerId },
        select: { id: true },
      });
      if (player) {
        isCaptainInRoster = await this.teamPlayerRepository.exists({
          where: {
            teamId: team.id,
            playerId: player.id,
            role: TeamPlayerRole.CAPTAIN,
            isActive: true,
          },
        });
      }
    }

    if (!isDirectOwner && !isCaptainInRoster) {
      throw new ForbiddenException(
        'Hanya pemilik atau kapten tim yang dapat mengubah profil tim ini.',
      );
    }

    if (dto.name !== undefined && dto.name.trim()) {
      const trimmedName = dto.name.trim();
      if (trimmedName !== team.name) {
        team.name = trimmedName;
        // Perbarui publicSlug secara unik jika nama tim berubah
        const baseSlug = generateSlug(trimmedName);
        let candidateSlug = baseSlug;
        let counter = 1;
        while (true) {
          const existing = await this.teamRepository.findOne({
            where: { publicSlug: candidateSlug },
            select: { id: true },
          });
          if (!existing || existing.id === team.id) break;
          candidateSlug = `${baseSlug}-${counter}`;
          counter++;
        }
        team.publicSlug = candidateSlug;
      }
    }

    if (dto.shortCode !== undefined) {
      team.shortCode = dto.shortCode.trim().toUpperCase();
    }
    if (dto.logoUrl !== undefined) {
      team.logoUrl = dto.logoUrl || null;
    }
    if (dto.bannerUrl !== undefined) {
      team.bannerUrl = dto.bannerUrl || null;
    }
    if (dto.homeground !== undefined) {
      team.homeground = dto.homeground?.trim() || (null as any);
    }
    if (dto.establishedYear !== undefined) {
      team.establishedYear = dto.establishedYear?.trim() || (null as any);
    }
    if (dto.captainName !== undefined) {
      team.captainName = dto.captainName?.trim() || null;
    }
    if (dto.captainPhone !== undefined) {
      team.captainPhone = dto.captainPhone?.trim() || null;
    }
    if (dto.openSparring !== undefined) {
      team.openSparring = dto.openSparring;
    }
    if (dto.openRecruitment !== undefined) {
      team.openRecruitment = dto.openRecruitment;
    }

    return await this.teamRepository.save(team);
  }

  async getTeamMatchHistory(
    slug: string,
    filters: {
      result?: 'ALL' | 'WIN' | 'DRAW' | 'LOSS';
      status?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const team = await this.teamRepository.findOne({
      where: { publicSlug: slug },
      select: { id: true, name: true, shortCode: true, logoUrl: true, publicSlug: true },
    });

    if (!team) {
      throw new NotFoundException(`Tim dengan slug '${slug}' tidak ditemukan`);
    }

    const safePage = Math.max(1, Math.floor(filters.page || 1));
    const safeLimit = Math.min(50, Math.max(1, Math.floor(filters.limit || 10)));

    const qb = this.matchRepository
      .createQueryBuilder('match')
      .leftJoinAndSelect('match.homeTeam', 'homeTeam')
      .leftJoinAndSelect('match.awayTeam', 'awayTeam')
      .leftJoinAndSelect('match.event', 'event')
      .leftJoinAndSelect('match.events', 'matchEvent')
      .leftJoinAndSelect('matchEvent.scorer', 'scorer')
      .leftJoinAndSelect('matchEvent.assist', 'assist')
      .leftJoinAndSelect('matchEvent.targetPlayer', 'targetPlayer') // <-- Tambahkan join ini
      .where('(match.homeTeamId = :teamId OR match.awayTeamId = :teamId)', {
        teamId: team.id,
      })
      .andWhere('(match.eventId IS NULL OR event.status NOT IN (:...excludedEventStatuses))', {
        excludedEventStatuses: [EventStatus.CANCELLED, EventStatus.DRAFT],
      });

    // Filter status pertandingan (default: FINISHED + LIVE agar hasil pertandingan & laga berjalan tampil)
    if (filters.status && filters.status !== 'ALL') {
      qb.andWhere('match.status = :status', { status: filters.status });
    } else {
      qb.andWhere('match.status IN (:...statuses)', {
        statuses: [MatchStatus.FINISHED, MatchStatus.LIVE, MatchStatus.SCHEDULED],
      });
    }

    qb.orderBy('match.createdAt', 'DESC').addOrderBy('match.matchNumber', 'DESC');

    const rawMatches = await qb.getMany();

    const mapped = rawMatches.map((match) => {
      const isHome = match.homeTeamId === team.id;
      const myScore = Number(isHome ? (match.homeScore ?? 0) : (match.awayScore ?? 0));
      const opponentScore = Number(isHome ? (match.awayScore ?? 0) : (match.homeScore ?? 0));
      const myPenalty = isHome ? match.homePenaltyScore : match.awayPenaltyScore;
      const opponentPenalty = isHome ? match.awayPenaltyScore : match.homePenaltyScore;

      let outcome: 'WIN' | 'DRAW' | 'LOSS' | 'UPCOMING' | 'LIVE' = 'UPCOMING';
      if (match.status === MatchStatus.LIVE) {
        outcome = 'LIVE';
      } else if (match.status === MatchStatus.FINISHED) {
        if (myScore > opponentScore) outcome = 'WIN';
        else if (myScore < opponentScore) outcome = 'LOSS';
        else if (myPenalty !== null && opponentPenalty !== null && myPenalty !== opponentPenalty) {
          outcome = myPenalty > opponentPenalty ? 'WIN' : 'LOSS';
        } else {
          outcome = 'DRAW';
        }
      }

      const opponentEntity = isHome ? match.awayTeam : match.homeTeam;
      const opponentPlaceholder = isHome ? match.awayPlaceholder : match.homePlaceholder;

      // Ringkasan kontributor gol & kartu tim ini pada match tersebut
      const myTeamSide = isHome ? 'HOME' : 'AWAY';
      const timelineEvents = (match.events ?? [])
        .sort((a, b) => a.minute - b.minute)
        .map((ev) => ({
          id: ev.id,
          minute: ev.minute,
          teamSide: ev.teamSide,
          isMyTeam: ev.teamSide === myTeamSide,
          type: ev.type,
          cardType: ev.cardType,
          scorerName: ev.scorer?.nickname || ev.scorer?.fullName || null,
          assistName: ev.assist?.nickname || ev.assist?.fullName || null,
          targetName: ev.targetPlayer?.nickname || ev.targetPlayer?.fullName || null,
        }));

      return {
        id: match.id,
        mode: match.mode,
        status: match.status,
        roundLabel: match.roundLabel,
        kickoffTime: match.kickoffTime,
        venueName: match.venueName || match.event?.venueName || null,
        pitchName: match.pitchName,
        playedAt: match.periodStartedAt || match.createdAt,
        isVerifiedStats: match.isVerifiedStats,
        isHome,
        outcome,
        myScore,
        opponentScore,
        myPenaltyScore: myPenalty,
        opponentPenaltyScore: opponentPenalty,
        opponent: {
          id: opponentEntity?.id ?? null,
          name: opponentEntity?.name || opponentPlaceholder || 'TBD Opponent',
          shortCode: opponentEntity?.shortCode || 'OPP',
          logoUrl: opponentEntity?.logoUrl ?? null,
          publicSlug: opponentEntity?.publicSlug ?? null,
        },
        event: match.event
          ? {
              id: match.event.id,
              title: match.event.title,
              slug: match.event.slug,
            }
          : null,
        teamEvents: timelineEvents,
      };
    });

    // Filter berdasarkan hasil akhir (WIN / DRAW / LOSS)
    const resultFilter = filters.result || 'ALL';
    const filtered =
      resultFilter === 'ALL' ? mapped : mapped.filter((m) => m.outcome === resultFilter);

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
      },
    };
  }

  // HELPER: Formula KPR (1.0 - 10.0)
  private calculateKprRating(
    position: PlayerPosition,
    matchesPlayed: number,
    goals: number,
    assists: number,
    cleanSheets: number,
    conceded: number,
  ): number {
    if (matchesPlayed === 0) return 6.0;

    let points = 0;
    if (position === PlayerPosition.GK) {
      points = cleanSheets * 2.0 - conceded * 0.5 + assists * 1.0;
    } else if (position === PlayerPosition.DF) {
      points = cleanSheets * 1.2 - conceded * 0.3 + goals * 1.5 + assists * 1.0;
    } else {
      points = goals * 1.5 + assists * 1.0;
    }

    const avgContrib = points / matchesPlayed;
    const calculated = 6.0 + avgContrib * 1.2;
    return Number(Math.max(1.0, Math.min(10.0, calculated)).toFixed(1));
  }

  public generateTempTeamSlug(name: string): string {
    const base = name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .slice(0, 60);
    const suffix = randomBytes(3).toString('hex');
    return `${base || 'guest-team'}-tmp-${suffix}`;
  }

  async getPublicTeams(filters: {
    search?: string;
    region?: string;
    status?: string;
    sortBy?: string;
    page?: number;
    limit?: number;
  }) {
    const safePage = Math.max(1, Math.floor(filters.page || 1));
    const safeLimit = Math.min(50, Math.max(1, Math.floor(filters.limit || 12)));

    const teams = await this.teamRepository.find({
      where: { teamType: TeamType.OFFICIAL },
      relations: {
        teamPlayers: {
          player: true,
        },
        homeMatches: true,
        awayMatches: true,
      },
      order: {
        isVerified: 'DESC',
        eloRating: 'DESC',
        createdAt: 'DESC',
      },
    });

    const mapped = teams.map((team) => {
      const activePlayers = (team.teamPlayers ?? []).filter((tp) => tp.isActive);
      const totalSquad = activePlayers.length;

      const captainMember = activePlayers.find((tp) => tp.role === TeamPlayerRole.CAPTAIN);
      const captainName =
        team.captainName?.trim() || captainMember?.player?.fullName || 'Kapten Tim';

      const finishedMatches = [...(team.homeMatches ?? []), ...(team.awayMatches ?? [])].filter(
        (m) => m.status === MatchStatus.FINISHED,
      );

      let wins = 0;
      let draws = 0;
      let losses = 0;
      let goalsScored = 0;

      for (const match of finishedMatches) {
        const isHome = match.homeTeamId === team.id;
        const myScore = isHome ? Number(match.homeScore ?? 0) : Number(match.awayScore ?? 0);
        const opponentScore = isHome ? Number(match.awayScore ?? 0) : Number(match.homeScore ?? 0);

        goalsScored += myScore;

        if (myScore > opponentScore) wins++;
        else if (myScore === opponentScore) draws++;
        else losses++;
      }

      const matchesPlayed = finishedMatches.length;
      const winRate = matchesPlayed > 0 ? Math.round((wins / matchesPlayed) * 100) : 0;

      const homebase = team.homeground?.trim() || undefined;
      let city = 'Indonesia';
      if (homebase) {
        const parts = homebase
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        city = parts.length > 1 ? parts[parts.length - 1] : homebase;
      }

      const code =
        team.shortCode?.trim().toUpperCase() ||
        team.name
          .replace(/[^a-zA-Z0-9]/g, '')
          .slice(0, 3)
          .toUpperCase()
          .padEnd(3, 'X');

      const parsedYear = team.establishedYear ? Number(team.establishedYear) : NaN;

      return {
        id: team.id,
        slug: team.publicSlug,
        name: team.name,
        code,
        logoUrl: team.logoUrl ?? null,
        city,
        homebase,
        captainName,
        totalSquad,
        matchesPlayed,
        wins,
        draws,
        losses,
        winRate,
        goalsScored,
        isVerified: Boolean(team.isVerified),
        openSparring: Boolean(team.openSparring),
        openRecruitment: Boolean(team.openRecruitment),
        foundedYear: !Number.isNaN(parsedYear) ? parsedYear : undefined,
        _eloRating: team.eloRating ?? 1600,
      };
    });

    // Filtering
    let filtered = mapped;

    if (filters.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.code.toLowerCase().includes(q) ||
          t.captainName.toLowerCase().includes(q) ||
          t.city.toLowerCase().includes(q) ||
          (t.homebase && t.homebase.toLowerCase().includes(q)),
      );
    }

    if (filters.region && filters.region !== 'Semua Region') {
      const reg = filters.region.trim().toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.city.toLowerCase().includes(reg) ||
          (t.homebase && t.homebase.toLowerCase().includes(reg)),
      );
    }

    if (filters.status === 'OPEN_SPARRING') {
      filtered = filtered.filter((t) => t.openSparring);
    } else if (filters.status === 'OPEN_RECRUITMENT') {
      filtered = filtered.filter((t) => t.openRecruitment);
    }

    // Sorting
    const sortBy = filters.sortBy || 'WIN_RATE';
    filtered.sort((a, b) => {
      if (sortBy === 'WIN_RATE') {
        if (b.winRate !== a.winRate) return b.winRate - a.winRate;
        if (b.matchesPlayed !== a.matchesPlayed) {
          return b.matchesPlayed - a.matchesPlayed;
        }
        return b._eloRating - a._eloRating;
      }
      if (sortBy === 'MATCHES') {
        if (b.matchesPlayed !== a.matchesPlayed) {
          return b.matchesPlayed - a.matchesPlayed;
        }
        return b.winRate - a.winRate;
      }
      if (sortBy === 'SQUAD') {
        if (b.totalSquad !== a.totalSquad) return b.totalSquad - a.totalSquad;
        return b.winRate - a.winRate;
      }
      return a.name.localeCompare(b.name);
    });

    // Global Summary (disisipkan ke meta agar terbawa oleh Global Response Interceptor)
    const totalTeams = filtered.length;
    const totalPlayers = filtered.reduce((acc, t) => acc + t.totalSquad, 0);
    const avgWinRate =
      totalTeams > 0 ? Math.round(filtered.reduce((acc, t) => acc + t.winRate, 0) / totalTeams) : 0;

    const summary = {
      totalTeams,
      totalPlayers,
      avgWinRate,
    };

    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / safeLimit));
    const startIndex = (safePage - 1) * safeLimit;
    const items = filtered
      .slice(startIndex, startIndex + safeLimit)
      .map(({ _eloRating, ...publicTeam }) => publicTeam);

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

  async updateTeamSettings(
    teamId: string,
    customerId: string,
    dto: {
      openRecruitment?: boolean;
      openSparring?: boolean;
      homeground?: string;
      captainPhone?: string;
    },
  ) {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new NotFoundException('Tim tidak ditemukan.');
    }

    const isOwner = team.createdById === customerId || team.ownerId === customerId;
    // console.log({ isOwner, dto })
    if (!isOwner) {
      const isCaptain = await this.teamRepository.manager
        .createQueryBuilder('TeamPlayer', 'tp')
        .innerJoin('tp.player', 'player')
        .where('tp.teamId = :teamId', { teamId })
        .andWhere('player.customerId = :customerId', { customerId })
        .andWhere('tp.role = :role', { role: TeamPlayerRole.CAPTAIN })
        .andWhere('tp.isActive = true')
        .getExists();

      if (!isCaptain) {
        throw new ForbiddenException(
          'Hanya pemilik atau kapten tim yang dapat mengubah pengaturan tim.',
        );
      }
    }

    if (dto.openRecruitment !== undefined) team.openRecruitment = dto.openRecruitment;
    if (dto.openSparring !== undefined) team.openSparring = dto.openSparring;
    if (dto.homeground !== undefined) team.homeground = dto.homeground.trim() || null;
    if (dto.captainPhone !== undefined) team.captainPhone = dto.captainPhone.trim() || null;

    return this.teamRepository.save(team);
  }
}
