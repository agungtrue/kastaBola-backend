import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Event } from './entities/event.entity.js';
import { EventRegistration, RegistrationStatus } from './entities/event-registration.entity.js';
import { Match } from '../matches/entities/match.entity.js';
import { MatchStatus, ScheduleStatus } from '../../common/enums/identity.enum.js';
import { DrawFormat, GenerateScheduleDto } from './dto/generate-schedule.dto.js';
import { StandingsService } from './standings.service.js';
import { Subscription } from 'rxjs';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { UpdateEventInfoDto } from './dto/update-event-info.dto.js';

interface TeamSlot {
  id: string;
  name: string;
  logoUrl: string | null;
}

interface RawPair {
  roundNumber: number;
  roundLabel: string;
  groupName?: string | null;
  home: TeamSlot | null;
  away: TeamSlot | null;
  homePlaceholder?: string | null;
  awayPlaceholder?: string | null;
}

export interface ScheduleTimeSummary {
  rentalDurationMinutes: number;
  pitchCount: number;
  totalMatches: number;
  totalTimeSlots: number;
  startTime: string;
  estimatedEndTime: string;
  matchDurationMinutes: number;
  breakMinutes: number;
  totalUsedMinutes: number;
  remainingMinutes: number;
  isOvertime: boolean;
  recommendedMatchDuration: number;
}

@Injectable()
export class EventScheduleService {
  constructor(
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
    @InjectRepository(Match)
    private readonly matchRepository: Repository<Match>,
    private readonly dataSource: DataSource,
    private readonly standingsService: StandingsService,
    private readonly subscriptionService: SubscriptionsService,
  ) {}

  /**
   * GET /events/:id/schedule
   * Mengembalikan daftar pertandingan beserta analisis kapasitas waktu sewa (timeSummary)
   */
  async getEventSchedule(eventId: string) {
    const event = await this.eventRepository.findOne({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    await this.standingsService.propagateKnockoutWinners(eventId);

    const matches = await this.matchRepository.find({
      where: { eventId },
      relations: {
        homeTeam: true,
        awayTeam: true,
        homeSquad: true,
        awaySquad: true
      },
      order: { matchNumber: 'ASC' },
    });

    const firstMatch = matches[0];
    const startTime = firstMatch?.startTime ?? this.extractWibStartTime(event.eventDate);
    const matchDurationMinutes = firstMatch?.matchDuration ?? event.defaultMatchDuration ?? 20;
    const breakMinutes = firstMatch?.bufferDuration ?? event.defaultBreakMinutes ?? 5;
    const pitchCount = Math.max(1, event.pitchCount ?? 1);
    const rentalDurationMinutes = event.durationMinutes ?? 120;

    const timeSummary = this.buildTimeSummary({
      rentalDurationMinutes,
      pitchCount,
      totalMatches: matches.length,
      startTime,
      matchDurationMinutes,
      breakMinutes,
    });

    return {
      scheduleStatus: event.scheduleStatus,
      matches: matches.map((m) => this.formatMatchResponse(m)),
      timeSummary,
    };
  }

  async updateEventDetails(eventId: string, userId: string, dto: UpdateEventInfoDto) {
    const event = await this.eventRepository.findOne({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    if (event.createdById !== userId) {
      throw new ForbiddenException('Anda tidak memiliki akses untuk mengubah event ini.');
    }

    if (event.includeReferee === false) event.refereeFee = 0;
    if (event.includePhotographer === false) event.photographerFee = 0;
    if (event.includeWater === false) event.otherCosts = 0;

    Object.assign(event, dto);
    return this.eventRepository.save(event);
  }

  /**
   * POST /events/:id/schedule/generate
   * Melakukan drawing, kalkulasi waktu sewa / auto-fit durasi, dan simpan ke DB sebagai DRAFT
   */
  async generateScheduleDraft(eventId: string, dto: GenerateScheduleDto) {
    return this.dataSource.transaction(async (manager) => {
      const event = await manager.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!event) {
        throw new NotFoundException('Event tidak ditemukan.');
      }

      const confirmedRegs = await manager.find(EventRegistration, {
        where: {
          eventId,
          status: RegistrationStatus.CONFIRMED,
        },
        relations: {
          team: true,
        },
        order: { createdAt: 'ASC' },
      });

      const validTeams: TeamSlot[] = confirmedRegs
        .filter((reg) => Boolean(reg.team))
        .map((reg) => ({
          id: reg.team!.id,
          name: reg.team!.name,
          logoUrl: reg.team!.logoUrl ?? null,
        }));

      if (validTeams.length < 2) {
        throw new BadRequestException(
          'Minimal dibutuhkan 2 tim terkonfirmasi untuk melakukan generate jadwal.',
        );
      }

      const orderedTeams = dto.shuffle === false ? [...validTeams] : this.shuffleTeams(validTeams);

      const format = dto.format ?? this.inferDefaultFormat(event);

      let rawPairs: RawPair[] = [];
      if (format === DrawFormat.KNOCKOUT) {
        rawPairs = this.buildKnockoutPairs(orderedTeams);
      } else if (format === DrawFormat.LEAGUE_KNOCKOUT) {
        rawPairs = this.buildLeagueKnockoutPairs(
          orderedTeams,
          dto.matchesPerTeam ?? 3,
          dto.includeThirdPlace ?? false,
          dto.groupCount ?? 1,
        );
      } else {
        const rounds =
          format === DrawFormat.DOUBLE_ROUND_ROBIN
            ? Math.max(2, dto.rounds ?? 2)
            : Math.max(1, dto.rounds ?? 1);
        rawPairs = this.buildRoundRobinPairs(orderedTeams, rounds);
      }

      // Resolusi parameter waktu sewa & konfigurasi lapangan
      const rentalDurationMinutes = dto.rentalDurationMinutes ?? event.durationMinutes ?? 120;
      const pitchCount = Math.max(1, dto.pitchCount ?? event.pitchCount ?? 1);
      const breakMinutes = Math.max(0, dto.breakMinutes ?? event.defaultBreakMinutes ?? 5);
      const startTimeStr = dto.startTime ?? this.extractWibStartTime(event.eventDate);

      // Hitung rekomendasi durasi per game berdasarkan total slot pertandingan
      const totalMatches = rawPairs.length;
      const totalTimeSlots = Math.ceil(totalMatches / pitchCount);
      const recommendedDuration = this.calculateRecommendedDuration(
        rentalDurationMinutes,
        totalTimeSlots,
        breakMinutes,
      );

      let matchDuration = dto.matchDurationMinutes ?? event.defaultMatchDuration ?? 20;

      if (dto.autoFitDuration) {
        matchDuration = Math.max(5, recommendedDuration);
      }

      // Hapus draft lama saat Re-Draw
      await manager.delete(Match, { eventId });

      const startMinutes = this.parseTimeToMinutes(startTimeStr);
      const slotInterval = matchDuration + breakMinutes;

      const entitiesToSave = rawPairs.map((pair, idx) => {
        const timeSlotIndex = Math.floor(idx / pitchCount);
        const pitchNumber = (idx % pitchCount) + 1;
        const kickoffTime = this.formatMinutesToTime(startMinutes + timeSlotIndex * slotInterval);
        const resolvedPitchName =
          pitchCount === 1 && event.pitchName ? event.pitchName : `Lapangan ${pitchNumber}`;

        return manager.create(Match, {
          eventId,
          matchNumber: idx + 1,
          roundNumber: pair.roundNumber,
          roundLabel: pair.roundLabel,
          groupName: pair.groupName ?? null,
          kickoffTime,
          startTime: startTimeStr,
          matchDuration,
          bufferDuration: breakMinutes,
          venueName: event.venueName ?? null,
          pitchName: resolvedPitchName,
          homeTeamId: pair.home?.id ?? null,
          awayTeamId: pair.away?.id ?? null,
          homePlaceholder: pair.homePlaceholder ?? null,
          awayPlaceholder: pair.awayPlaceholder ?? null,
          homeScore: 0,
          awayScore: 0,
          status: MatchStatus.DRAFT,
        });
      });

      await manager.save(Match, entitiesToSave);

      // Simpan konfigurasi durasi & lapangan ke Event agar persisten
      event.durationMinutes = rentalDurationMinutes;
      event.pitchCount = pitchCount;
      event.defaultMatchDuration = matchDuration;
      event.defaultBreakMinutes = breakMinutes;
      event.scheduleStatus = ScheduleStatus.DRAFT;
      await manager.save(Event, event);

      const hydrated = await manager.find(Match, {
        where: { eventId },
        relations: {
          homeTeam: true,
          awayTeam: true,
        },
        order: { matchNumber: 'ASC' },
      });

      const timeSummary = this.buildTimeSummary({
        rentalDurationMinutes,
        pitchCount,
        totalMatches: hydrated.length,
        startTime: startTimeStr,
        matchDurationMinutes: matchDuration,
        breakMinutes,
      });

      return {
        scheduleStatus: event.scheduleStatus,
        matches: hydrated.map((m) => this.formatMatchResponse(m)),
        timeSummary,
      };
    });
  }

  /**
   * PATCH /events/:id/schedule/publish
   */
  async publishSchedule(eventId: string, currentUserId: string) {
    return this.dataSource.transaction(async (manager) => {
      const event = await manager.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!event) {
        throw new NotFoundException('Event tidak ditemukan.');
      }

      const matches = await manager.find(Match, {
        where: { eventId },
        order: { matchNumber: 'ASC' },
      });

      if (matches.length === 0) {
        throw new ConflictException(
          'Belum ada draft jadwal. Silakan generate jadwal terlebih dahulu sebelum mempublikasikan.',
        );
      }

      for (const match of matches) {
        if (match.status === MatchStatus.DRAFT) {
          match.status = MatchStatus.SCHEDULED;
        }
      }
      await manager.save(Match, matches);

      event.scheduleStatus = ScheduleStatus.PUBLISHED;
      await manager.save(Event, event);

      await this.standingsService.initializeStandings(eventId, manager);

      const ownerUserId = event.createdById || currentUserId;
      if (!ownerUserId) {
        throw new ForbiddenException('Pemilik event tidak valid.');
      }

      await this.subscriptionService.consumePremiumQuotaForEvent(
        manager,
        ownerUserId,
        eventId,
        event.organizerId,
      );

      const hydrated = await manager.find(Match, {
        where: { eventId },
        relations: {
          homeTeam: true,
          awayTeam: true,
        },
        order: { matchNumber: 'ASC' },
      });

      const firstMatch = hydrated[0];
      const timeSummary = this.buildTimeSummary({
        rentalDurationMinutes: event.durationMinutes ?? 120,
        pitchCount: Math.max(1, event.pitchCount ?? 1),
        totalMatches: hydrated.length,
        startTime: firstMatch?.startTime ?? this.extractWibStartTime(event.eventDate),
        matchDurationMinutes: firstMatch?.matchDuration ?? event.defaultMatchDuration ?? 20,
        breakMinutes: firstMatch?.bufferDuration ?? event.defaultBreakMinutes ?? 5,
      });

      return {
        scheduleStatus: event.scheduleStatus,
        matches: hydrated.map((m) => this.formatMatchResponse(m)),
        timeSummary,
      };
    });
  }

  // ============================================================================
  // PRIVATE TIME CALCULATOR & ALGORITHMS
  // ============================================================================

  private calculateRecommendedDuration(
    rentalDurationMinutes: number,
    totalTimeSlots: number,
    breakMinutes: number,
  ): number {
    if (totalTimeSlots <= 0) return 20;
    const totalBreakTime = Math.max(0, totalTimeSlots - 1) * breakMinutes;
    const availablePlayMinutes = rentalDurationMinutes - totalBreakTime;
    const rawPerMatch = Math.floor(availablePlayMinutes / totalTimeSlots);
    return Math.max(1, rawPerMatch);
  }

  private buildTimeSummary(params: {
    rentalDurationMinutes: number;
    pitchCount: number;
    totalMatches: number;
    startTime: string;
    matchDurationMinutes: number;
    breakMinutes: number;
  }): ScheduleTimeSummary {
    const {
      rentalDurationMinutes,
      pitchCount,
      totalMatches,
      startTime,
      matchDurationMinutes,
      breakMinutes,
    } = params;

    const totalTimeSlots = totalMatches > 0 ? Math.ceil(totalMatches / pitchCount) : 0;

    const totalUsedMinutes =
      totalTimeSlots > 0
        ? totalTimeSlots * matchDurationMinutes + Math.max(0, totalTimeSlots - 1) * breakMinutes
        : 0;

    const remainingMinutes = rentalDurationMinutes - totalUsedMinutes;
    const isOvertime = remainingMinutes < 0;

    const recommendedMatchDuration =
      totalTimeSlots > 0
        ? this.calculateRecommendedDuration(rentalDurationMinutes, totalTimeSlots, breakMinutes)
        : matchDurationMinutes;

    const startMinutes = this.parseTimeToMinutes(startTime);
    const estimatedEndTime = this.formatMinutesToTime(startMinutes + totalUsedMinutes);

    return {
      rentalDurationMinutes,
      pitchCount,
      totalMatches,
      totalTimeSlots,
      startTime,
      estimatedEndTime,
      matchDurationMinutes,
      breakMinutes,
      totalUsedMinutes,
      remainingMinutes,
      isOvertime,
      recommendedMatchDuration,
    };
  }

  private extractWibStartTime(eventDate?: Date | string | null): string {
    if (!eventDate) return '19:00';
    try {
      const dateObj = eventDate instanceof Date ? eventDate : new Date(eventDate);
      if (Number.isNaN(dateObj.getTime())) return '19:00';

      const formatted = new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Jakarta',
      }).format(dateObj);

      return /^([01]\d|2[0-3]):([0-5]\d)$/.test(formatted) ? formatted : '19:00';
    } catch {
      return '19:00';
    }
  }

  private shuffleTeams(teams: TeamSlot[]): TeamSlot[] {
    const arr = [...teams];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  private inferDefaultFormat(event: Event): DrawFormat {
    if (String(event.eventType) === 'KNOCKOUT') {
      return DrawFormat.KNOCKOUT;
    }
    return DrawFormat.ROUND_ROBIN;
  }

  private buildRoundRobinPairs(teams: TeamSlot[], rounds = 1): RawPair[] {
    const list: (TeamSlot | null)[] = [...teams];
    if (list.length % 2 !== 0) {
      list.push(null);
    }

    const totalRounds = list.length - 1;
    const half = list.length / 2;
    const firstLegPairs: RawPair[] = [];
    const working = [...list];

    for (let round = 0; round < totalRounds; round++) {
      const roundLabel =
        teams.length === 2
          ? 'EXHIBITION MATCH'
          : rounds > 1
            ? `LEG 1 • MATCHDAY ${round + 1}`
            : `PUTARAN ${round + 1}`;

      for (let i = 0; i < half; i++) {
        const t1 = working[i];
        const t2 = working[working.length - 1 - i];
        if (!t1 || !t2) continue;

        const isEvenRound = round % 2 === 1;
        firstLegPairs.push({
          roundNumber: round + 1,
          roundLabel,
          home: isEvenRound ? t2 : t1,
          away: isEvenRound ? t1 : t2,
        });
      }

      const last = working.pop()!;
      working.splice(1, 0, last);
    }

    const pairs: RawPair[] = [...firstLegPairs];

    // Gandakan untuk Leg 2, Leg 3, dst. sesuai jumlah `rounds`
    for (let leg = 2; leg <= rounds; leg++) {
      const legStartRound = totalRounds * (leg - 1);
      const shouldSwapHomeAway = leg % 2 === 0; // Leg genap (2, 4) tukar Home & Away

      for (const p of firstLegPairs) {
        pairs.push({
          roundNumber: legStartRound + p.roundNumber,
          roundLabel: `LEG ${leg} • MATCHDAY ${p.roundNumber}`,
          home: shouldSwapHomeAway ? p.away : p.home,
          away: shouldSwapHomeAway ? p.home : p.away,
        });
      }
    }

    return pairs;
  }

  private buildKnockoutPairs(teams: TeamSlot[]): RawPair[] {
    const count = teams.length;
    const bracketSize = Math.pow(2, Math.ceil(Math.log2(count)));
    const totalRounds = Math.log2(bracketSize);
    const byeCount = bracketSize - count;

    const firstRoundSlots: (TeamSlot | null)[] = [];
    let teamIdx = 0;

    for (let i = 0; i < bracketSize / 2; i++) {
      firstRoundSlots.push(teams[teamIdx++] ?? null);
      if (i < byeCount) {
        firstRoundSlots.push(null);
      } else {
        firstRoundSlots.push(teams[teamIdx++] ?? null);
      }
    }

    const pairs: RawPair[] = [];
    const round1Winners: { team: TeamSlot | null; label: string }[] = [];
    const round1Label = this.getKnockoutRoundLabel(1, totalRounds);

    for (let i = 0; i < firstRoundSlots.length; i += 2) {
      const home = firstRoundSlots[i];
      const away = firstRoundSlots[i + 1];

      if (home && !away) {
        round1Winners.push({ team: home, label: home.name });
      } else if (!home && away) {
        round1Winners.push({ team: away, label: away.name });
      } else if (home && away) {
        const matchOrder = pairs.length + 1;
        pairs.push({
          roundNumber: 1,
          roundLabel: round1Label,
          home,
          away,
        });
        round1Winners.push({
          team: null,
          label: `Pemenang Match #${matchOrder}`,
        });
      }
    }

    let currentAdvancers = round1Winners;
    let simulatedMatchCounter = pairs.length;

    for (let r = 2; r <= totalRounds; r++) {
      const nextAdvancers: { team: TeamSlot | null; label: string }[] = [];
      const rLabel = this.getKnockoutRoundLabel(r, totalRounds);

      for (let i = 0; i < currentAdvancers.length; i += 2) {
        const left = currentAdvancers[i];
        const right = currentAdvancers[i + 1];
        simulatedMatchCounter += 1;

        pairs.push({
          roundNumber: r,
          roundLabel: rLabel,
          home: left?.team ?? null,
          away: right?.team ?? null,
          homePlaceholder: left?.team ? null : (left?.label ?? 'TBD'),
          awayPlaceholder: right?.team ? null : (right?.label ?? 'TBD'),
        });

        nextAdvancers.push({
          team: null,
          label: `Pemenang Match #${simulatedMatchCounter}`,
        });
      }

      currentAdvancers = nextAdvancers;
    }

    return pairs;
  }

  private buildLeagueKnockoutPairs(
    teams: TeamSlot[],
    matchesPerTeam = 3,
    includeThirdPlace = false,
    groupCount = 1,
  ): RawPair[] {
    const safeGroupCount = Math.max(1, Math.floor(groupCount));

    // =========================================================================
    // CASE 1: SINGLE GROUP (Perilaku lama tetap 100% utuh)
    // =========================================================================
    if (safeGroupCount === 1) {
      const count = teams.length;

      if (count < 4) {
        throw new BadRequestException(
          'Format Klasemen + Top 4 Semifinal membutuhkan minimal 4 tim terkonfirmasi.',
        );
      }

      if (matchesPerTeam >= count) {
        throw new BadRequestException(
          `Jumlah main per tim (${matchesPerTeam}x) harus lebih kecil dari total peserta (${count} tim).`,
        );
      }

      if ((count * matchesPerTeam) % 2 !== 0) {
        throw new BadRequestException(
          `Kombinasi ${count} tim dengan ${matchesPerTeam}x main menghasilkan jumlah laga ganjil dan tidak bisa dibagi rata. Gunakan jumlah tim genap (misal 6 atau 8 tim).`,
        );
      }

      const working: (TeamSlot | null)[] = [...teams];
      const totalPossibleRounds = working.length - 1;
      const half = working.length / 2;
      const pairs: RawPair[] = [];

      for (let round = 0; round < Math.min(matchesPerTeam, totalPossibleRounds); round++) {
        for (let i = 0; i < half; i++) {
          const t1 = working[i];
          const t2 = working[working.length - 1 - i];
          if (!t1 || !t2) continue;

          const isEvenRound = round % 2 === 1;
          pairs.push({
            roundNumber: round + 1,
            roundLabel: `KLASEMEN • MATCHDAY ${round + 1}`,
            groupName: null,
            home: isEvenRound ? t2 : t1,
            away: isEvenRound ? t1 : t2,
          });
        }

        const last = working.pop()!;
        working.splice(1, 0, last);
      }

      const sfRound = matchesPerTeam + 1;
      const sf1MatchNumber = pairs.length + 1;
      pairs.push({
        roundNumber: sfRound,
        roundLabel: 'SEMIFINAL 1',
        home: null,
        away: null,
        homePlaceholder: 'Peringkat #1 Klasemen',
        awayPlaceholder: 'Peringkat #4 Klasemen',
      });

      const sf2MatchNumber = pairs.length + 1;
      pairs.push({
        roundNumber: sfRound,
        roundLabel: 'SEMIFINAL 2',
        home: null,
        away: null,
        homePlaceholder: 'Peringkat #2 Klasemen',
        awayPlaceholder: 'Peringkat #3 Klasemen',
      });

      const finalRound = sfRound + 1;
      if (includeThirdPlace) {
        pairs.push({
          roundNumber: finalRound,
          roundLabel: 'PEREBUTAN JUARA 3',
          home: null,
          away: null,
          homePlaceholder: `Kalah Match #${sf1MatchNumber}`,
          awayPlaceholder: `Kalah Match #${sf2MatchNumber}`,
        });
      }

      pairs.push({
        roundNumber: finalRound,
        roundLabel: 'FINAL',
        home: null,
        away: null,
        homePlaceholder: `Pemenang Match #${sf1MatchNumber}`,
        awayPlaceholder: `Pemenang Match #${sf2MatchNumber}`,
      });

      return pairs;
    }

    // =========================================================================
    // CASE 2: MULTI-GROUP (2, 3, 4+ Grup seperti Liga Champions)
    // =========================================================================
    if (teams.length < safeGroupCount * 2) {
      throw new BadRequestException(
        `Minimal dibutuhkan ${safeGroupCount * 2} tim terkonfirmasi untuk membagi menjadi ${safeGroupCount} grup.`,
      );
    }

    // Bagi tim merata ke Grup A, B, C, D, ...
    const groups: { code: string; teams: TeamSlot[] }[] = Array.from(
      { length: safeGroupCount },
      (_, i) => ({
        code: String.fromCharCode(65 + i),
        teams: [],
      }),
    );
    teams.forEach((team, idx) => {
      groups[idx % safeGroupCount].teams.push(team);
    });

    // Bangun laga per grup dengan Circle-Method (support jumlah tim ganjil di dalam grup via BYE = null)
    const matchesByRound = new Map<number, RawPair[]>();
    let maxGroupRound = 0;

    for (const group of groups) {
      const working: (TeamSlot | null)[] = [...group.teams];
      if (working.length % 2 === 1) {
        working.push(null); // Slot BYE jika jumlah tim di grup ganjil
      }

      const totalPossibleRounds = working.length - 1;
      const roundsToGenerate = Math.min(matchesPerTeam, totalPossibleRounds);
      const half = working.length / 2;

      for (let round = 0; round < roundsToGenerate; round++) {
        const roundNum = round + 1;
        if (!matchesByRound.has(roundNum)) {
          matchesByRound.set(roundNum, []);
        }

        for (let i = 0; i < half; i++) {
          const t1 = working[i];
          const t2 = working[working.length - 1 - i];
          if (!t1 || !t2) continue;

          const isEvenRound = round % 2 === 1;
          matchesByRound.get(roundNum)!.push({
            roundNumber: roundNum,
            roundLabel: `GRUP ${group.code} • MATCHDAY ${roundNum}`,
            groupName: group.code,
            home: isEvenRound ? t2 : t1,
            away: isEvenRound ? t1 : t2,
          });
        }

        if (roundNum > maxGroupRound) {
          maxGroupRound = roundNum;
        }

        const last = working.pop()!;
        working.splice(1, 0, last);
      }
    }

    // Susun berurutan per Matchday (MD1 semua grup -> MD2 semua grup -> dst)
    const pairs: RawPair[] = [];
    for (let r = 1; r <= maxGroupRound; r++) {
      pairs.push(...(matchesByRound.get(r) ?? []));
    }

    // Tambahkan Fase Gugur (Knockout) berdasarkan jumlah grup
    let currentRound = maxGroupRound + 1;
    const startMatchNum = pairs.length + 1;

    if (safeGroupCount === 2) {
      const sf1 = startMatchNum;
      const sf2 = startMatchNum + 1;

      pairs.push(
        {
          roundNumber: currentRound,
          roundLabel: 'SEMIFINAL 1',
          home: null,
          away: null,
          homePlaceholder: 'Juara Grup A',
          awayPlaceholder: 'Runner-up Grup B',
        },
        {
          roundNumber: currentRound,
          roundLabel: 'SEMIFINAL 2',
          home: null,
          away: null,
          homePlaceholder: 'Juara Grup B',
          awayPlaceholder: 'Runner-up Grup A',
        },
      );

      currentRound += 1;
      if (includeThirdPlace) {
        pairs.push({
          roundNumber: currentRound,
          roundLabel: 'PEREBUTAN JUARA 3',
          home: null,
          away: null,
          homePlaceholder: `Kalah Match #${sf1}`,
          awayPlaceholder: `Kalah Match #${sf2}`,
        });
      }

      pairs.push({
        roundNumber: currentRound,
        roundLabel: 'FINAL',
        home: null,
        away: null,
        homePlaceholder: `Pemenang Match #${sf1}`,
        awayPlaceholder: `Pemenang Match #${sf2}`,
      });
    } else if (safeGroupCount === 4) {
      const qf1 = startMatchNum;
      const qf2 = startMatchNum + 1;
      const qf3 = startMatchNum + 2;
      const qf4 = startMatchNum + 3;

      pairs.push(
        {
          roundNumber: currentRound,
          roundLabel: 'PEREMPAT FINAL 1',
          home: null,
          away: null,
          homePlaceholder: 'Juara Grup A',
          awayPlaceholder: 'Runner-up Grup B',
        },
        {
          roundNumber: currentRound,
          roundLabel: 'PEREMPAT FINAL 2',
          home: null,
          away: null,
          homePlaceholder: 'Juara Grup C',
          awayPlaceholder: 'Runner-up Grup D',
        },
        {
          roundNumber: currentRound,
          roundLabel: 'PEREMPAT FINAL 3',
          home: null,
          away: null,
          homePlaceholder: 'Juara Grup B',
          awayPlaceholder: 'Runner-up Grup A',
        },
        {
          roundNumber: currentRound,
          roundLabel: 'PEREMPAT FINAL 4',
          home: null,
          away: null,
          homePlaceholder: 'Juara Grup D',
          awayPlaceholder: 'Runner-up Grup C',
        },
      );

      currentRound += 1;
      const sf1 = startMatchNum + 4;
      const sf2 = startMatchNum + 5;

      pairs.push(
        {
          roundNumber: currentRound,
          roundLabel: 'SEMIFINAL 1',
          home: null,
          away: null,
          homePlaceholder: `Pemenang Match #${qf1}`,
          awayPlaceholder: `Pemenang Match #${qf2}`,
        },
        {
          roundNumber: currentRound,
          roundLabel: 'SEMIFINAL 2',
          home: null,
          away: null,
          homePlaceholder: `Pemenang Match #${qf3}`,
          awayPlaceholder: `Pemenang Match #${qf4}`,
        },
      );

      currentRound += 1;
      if (includeThirdPlace) {
        pairs.push({
          roundNumber: currentRound,
          roundLabel: 'PEREBUTAN JUARA 3',
          home: null,
          away: null,
          homePlaceholder: `Kalah Match #${sf1}`,
          awayPlaceholder: `Kalah Match #${sf2}`,
        });
      }

      pairs.push({
        roundNumber: currentRound,
        roundLabel: 'FINAL',
        home: null,
        away: null,
        homePlaceholder: `Pemenang Match #${sf1}`,
        awayPlaceholder: `Pemenang Match #${sf2}`,
      });
    } else {
      // 3 grup / >4 grup
      const sf1 = startMatchNum;
      const sf2 = startMatchNum + 1;

      pairs.push(
        {
          roundNumber: currentRound,
          roundLabel: 'SEMIFINAL 1',
          home: null,
          away: null,
          homePlaceholder: 'Juara Grup A',
          awayPlaceholder: 'Runner-up Terbaik',
        },
        {
          roundNumber: currentRound,
          roundLabel: 'SEMIFINAL 2',
          home: null,
          away: null,
          homePlaceholder: 'Juara Grup B',
          awayPlaceholder: 'Juara Grup C',
        },
      );

      currentRound += 1;
      if (includeThirdPlace) {
        pairs.push({
          roundNumber: currentRound,
          roundLabel: 'PEREBUTAN JUARA 3',
          home: null,
          away: null,
          homePlaceholder: `Kalah Match #${sf1}`,
          awayPlaceholder: `Kalah Match #${sf2}`,
        });
      }

      pairs.push({
        roundNumber: currentRound,
        roundLabel: 'FINAL',
        home: null,
        away: null,
        homePlaceholder: `Pemenang Match #${sf1}`,
        awayPlaceholder: `Pemenang Match #${sf2}`,
      });
    }

    return pairs;
  }

  private getKnockoutRoundLabel(round: number, totalRounds: number): string {
    const remaining = totalRounds - round;
    if (remaining === 0) return 'FINAL';
    if (remaining === 1) return 'SEMIFINAL';
    if (remaining === 2) return 'PEREMPAT FINAL';
    return `BABAK ${round}`;
  }

  private parseTimeToMinutes(timeStr: string): number {
    const [h, m] = timeStr.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  }

  private formatMinutesToTime(totalMinutes: number): string {
    const normalized = ((totalMinutes % 1440) + 1440) % 1440;
    const hours = Math.floor(normalized / 60)
      .toString()
      .padStart(2, '0');
    const mins = (normalized % 60).toString().padStart(2, '0');
    return `${hours}:${mins}`;
  }

  private formatMatchResponse(m: Match) {
    return {
      id: m.id,
      matchNumber: m.matchNumber,
      roundNumber: m.roundNumber,
      round: m.roundLabel,
      time: m.kickoffTime,
      pitch: m.pitchName,
      homeTeamId: m.homeTeamId ?? m.homeSquadId,
      awayTeamId: m.awayTeamId ?? m.awaySquadId,
      homeTeam: m.homeTeam?.name ?? m.homeSquad?.name ?? m.homePlaceholder ?? 'TBD',
      awayTeam: m.awayTeam?.name ?? m.awaySquad?.name ?? m.awayPlaceholder ?? 'TBD',
      homeLogoUrl: m.homeTeam?.logoUrl ?? null,
      awayLogoUrl: m.awayTeam?.logoUrl ?? null,
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      status: m.status,
    };
  }
}
