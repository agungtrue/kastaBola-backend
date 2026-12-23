import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull, Repository } from 'typeorm';
import { EventStanding } from '../organizers/entities/event-standing.entity.js';
import { Event } from '../organizers/entities/event.entity.js';
import { Match } from '../matches/entities/match.entity.js';
import {
  EventRegistration,
  RegistrationStatus,
} from '../organizers/entities/event-registration.entity.js';
import {
  EventStatus,
  MatchEventType,
  MatchStatus,
  TeamSide,
} from '../../common/enums/identity.enum.js';
import {
  EventStandingsResponse,
  MatchSide,
  StandingRowResponse,
  UpdateMatchScoreDto,
} from '../organizers/dto/standings-and-match.dto.js';
import {
  EventKnockoutBracketResponse,
  KnockoutChampionDto,
  KnockoutMatchNodeDto,
} from './dto/knockout-bracket.dto.js';
import { MatchEvent } from '../matches/entities/match-event.entity.js';

const KNOCKOUT_KEYWORDS = [
  'SEMIFINAL',
  'FINAL',
  'PEREBUTAN JUARA',
  'PEREMPAT FINAL',
  'BABAK ',
  'KNOCKOUT',
];

@Injectable()
export class StandingsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(EventStanding)
    private readonly standingRepo: Repository<EventStanding>,
    @InjectRepository(Event)
    private readonly eventRepo: Repository<Event>,
    @InjectRepository(Match)
    private readonly matchRepo: Repository<Match>,
    @InjectRepository(EventRegistration)
    private readonly registrationRepo: Repository<EventRegistration>,
    @InjectRepository(MatchEvent)
    private readonly matchEventRepo: Repository<MatchEvent>,
  ) {}

  isKnockoutMatch(roundLabel?: string | null): boolean {
    const upper = (roundLabel || '').toUpperCase();
    return KNOCKOUT_KEYWORDS.some((kw) => upper.includes(kw));
  }

  /**
   * Dipanggil otomatis oleh EventScheduleService saat jadwal di-publish.
   */
  async initializeStandings(eventId: string, externalManager?: EntityManager): Promise<void> {
    const run = async (manager: EntityManager) => {
      const matches = await manager.find(Match, { where: { eventId } });
      const groupMatches = matches.filter((m) => !this.isKnockoutMatch(m.roundLabel));

      // Jika murni KNOCKOUT (tidak ada laga fase grup/klasemen), bersihkan klasemen jika ada & return
      if (groupMatches.length === 0) {
        await manager.delete(EventStanding, { eventId });
        return;
      }

      const hasStartedMatch = matches.some((m) => m.status === 'LIVE' || m.status === 'FINISHED');
      if (hasStartedMatch) {
        throw new BadRequestException(
          'Tidak dapat menginisialisasi ulang klasemen karena sudah ada pertandingan yang berjalan atau selesai.',
        );
      }

      const approvedRegs = await manager.find(EventRegistration, {
        where: { eventId, status: RegistrationStatus.CONFIRMED },
        order: { createdAt: 'ASC' },
      });

      await manager.delete(EventStanding, { eventId });

      const validRegs = approvedRegs.filter(
        (reg): reg is typeof reg & { teamId: string } => reg.teamId !== null,
      );

      const rows = validRegs.map((reg, index) =>
        manager.create(EventStanding, {
          eventId,
          teamId: reg.teamId,
          groupName: null,
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          goalDifference: 0,
          points: 0,
          rank: index + 1,
          isQualified: false,
          seedOrder: index + 1,
        }),
      );

      if (rows.length > 0) {
        await manager.save(EventStanding, rows);
      }
    };

    if (externalManager) {
      await run(externalManager);
    } else {
      await this.dataSource.transaction(run);
    }
  }

  /**
   * Update status & skor pertandingan (LIVE / FINISHED / WO) oleh EO.
   */
  async updateMatchScore(
    eventId: string,
    matchId: string,
    userId: string,
    dto: UpdateMatchScoreDto,
  ) {
    return this.dataSource.transaction(async (manager) => {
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
          'Anda tidak memiliki akses untuk mengubah skor pertandingan ini.',
        );
      }

      const match = await manager.findOne(Match, {
        where: { id: matchId, eventId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!match) {
        throw new NotFoundException('Pertandingan tidak ditemukan.');
      }

      if (match.status === 'DRAFT') {
        throw new BadRequestException(
          'Publikasikan jadwal terlebih dahulu sebelum memulai pertandingan.',
        );
      }

      if (!match.homeTeamId || !match.awayTeamId) {
        throw new BadRequestException(
          'Tim kandang dan tandang belum terisi (masih TBD). Selesaikan babak sebelumnya terlebih dahulu.',
        );
      }

      const isKnockout = this.isKnockoutMatch(match.roundLabel);

      // Hitung skor final berdasarkan input normal atau Walkover (WO 3-0)
      let homeScore = dto.homeScore ?? match.homeScore ?? 0;
      let awayScore = dto.awayScore ?? match.awayScore ?? 0;

      if (dto.isWalkover) {
        if (!dto.walkoverWinner) {
          throw new BadRequestException('Pilih tim pemenang Walkover (HOME atau AWAY).');
        }
        homeScore = dto.walkoverWinner === MatchSide.HOME ? 3 : 0;
        awayScore = dto.walkoverWinner === MatchSide.AWAY ? 3 : 0;
      }

      if (dto.status === MatchStatus.FINISHED) {
        if (isKnockout && homeScore === awayScore && !dto.penaltyWinner) {
          throw new BadRequestException(
            'Pertandingan babak gugur tidak boleh berakhir imbang. Masukkan skor akhir termasuk adu penalti atau pilih pemenang penalti.',
          );
        }
      }

      // Simpan skor sebelum diubah untuk menghitung selisih (delta)
      const prevHomeScore = match.homeScore ?? 0;
      const prevAwayScore = match.awayScore ?? 0;

      match.status = dto.status;
      if (dto.status === MatchStatus.SCHEDULED) {
        match.homeScore = null;
        match.awayScore = null;

        // Jika di-reset ke SCHEDULED, bersihkan log gol anonim (scorerPlayerId = null)
        // supaya tidak meninggalkan skor hantu
        await manager.delete(MatchEvent, {
          matchId,
          type: MatchEventType.GOAL,
          scorerPlayerId: IsNull(),
        });
      } else {
        match.homeScore = homeScore;
        match.awayScore = awayScore;

        // Sinkronisasi delta gol HOME & AWAY ke tabel match_events
        const sides: { side: TeamSide; prev: number; next: number }[] = [
          { side: TeamSide.HOME, prev: prevHomeScore, next: homeScore },
          { side: TeamSide.AWAY, prev: prevAwayScore, next: awayScore },
        ];

        const currentMinute = this.getCurrentMatchMinute(match);

        for (const s of sides) {
          const delta = s.next - s.prev;

          if (delta > 0) {
            // Skor naik via Skor Cepat -> tambahkan GOAL tanpa scorerPlayerId
            const anonGoals = Array.from({ length: delta }, () =>
              manager.create(MatchEvent, {
                matchId,
                teamSide: s.side,
                minute: currentMinute,
                type: MatchEventType.GOAL,
                cardType: null,
                scorerPlayerId: null,
                assistPlayerId: null,
                targetPlayerId: null,
              }),
            );
            await manager.save(MatchEvent, anonGoals);
          } else if (delta < 0) {
            // Skor turun via Skor Cepat -> hapus GOAL anonim (scorerPlayerId IS NULL) terlebih dahulu
            // agar gol yang sudah dicatat dengan nama pemain di Match Engine tetap aman
            const toRemoveCount = Math.abs(delta);
            const anonEvents = await manager.find(MatchEvent, {
              where: {
                matchId,
                teamSide: s.side,
                type: MatchEventType.GOAL,
                scorerPlayerId: IsNull(),
              },
              order: { createdAt: 'DESC' },
              take: toRemoveCount,
            });

            if (anonEvents.length > 0) {
              await manager.remove(MatchEvent, anonEvents);
            }
          }
        }
      }

      await manager.save(Match, match);

      await this.syncParentEventStatus(eventId, match.status, manager);

      // Efek domino pasca-update pertandingan
      if (isKnockout) {
        if (dto.status === MatchStatus.FINISHED) {
          await this.advanceKnockoutWinner(eventId, match, dto.penaltyWinner, manager);
        } else {
          // Reset slot babak berikutnya jika status dikembalikan ke LIVE / SCHEDULED
          await this.advanceKnockoutWinner(eventId, match, undefined, manager);
        }
      } else {
        await this.recalculateStandings(eventId, manager);
      }

      return match;
    });
  }

  /**
   * Kalkulasi ulang idempoten seluruh tabel klasemen dari match fase grup yang FINISHED.
   */
  async recalculateStandings(eventId: string, manager: EntityManager): Promise<void> {
    const standings = await manager.find(EventStanding, {
      where: { eventId },
    });

    if (standings.length === 0) return;

    const allMatches = await manager.find(Match, {
      where: { eventId },
      order: { matchNumber: 'ASC' },
    });

    const groupMatches = allMatches.filter((m) => !this.isKnockoutMatch(m.roundLabel));
    const knockoutMatches = allMatches.filter((m) => this.isKnockoutMatch(m.roundLabel));

    const countedGroupMatches = groupMatches.filter(
      (m) => (m.status === 'FINISHED' || m.status === 'LIVE') && m.homeTeamId && m.awayTeamId,
    );

    // Reset statistik seluruh tim ke 0 sebelum hitung ulang
    const statsMap = new Map<string, EventStanding>();
    for (const row of standings) {
      row.played = 0;
      row.won = 0;
      row.drawn = 0;
      row.lost = 0;
      row.goalsFor = 0;
      row.goalsAgainst = 0;
      row.goalDifference = 0;
      row.points = 0;
      statsMap.set(row.teamId, row);
    }

    // Akumulasi hasil dari seluruh laga FINISHED
    // Akumulasi poin & gol dari laga FINISHED + LIVE
    for (const m of countedGroupMatches) {
      const home = statsMap.get(m.homeTeamId!);
      const away = statsMap.get(m.awayTeamId!);
      if (!home || !away) continue;

      const hs = m.homeScore ?? 0;
      const as = m.awayScore ?? 0;

      home.played += 1;
      away.played += 1;

      home.goalsFor += hs;
      home.goalsAgainst += as;
      away.goalsFor += as;
      away.goalsAgainst += hs;

      if (hs > as) {
        home.won += 1;
        home.points += 3;
        away.lost += 1;
      } else if (hs < as) {
        away.won += 1;
        away.points += 3;
        home.lost += 1;
      } else {
        home.drawn += 1;
        away.drawn += 1;
        home.points += 1;
        away.points += 1;
      }
    }

    for (const row of standings) {
      row.goalDifference = row.goalsFor - row.goalsAgainst;
    }

    // Urutkan peringkat: Poin -> Selisih Gol -> Gol Masuk -> Head-to-Head -> Seed Awal
    standings.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.goalDifference !== a.goalDifference) {
        return b.goalDifference - a.goalDifference;
      }
      if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;

      // Cek Head-to-Head langsung jika pernah bertemu
      const h2h = this.compareHeadToHead(a.teamId, b.teamId, countedGroupMatches);
      if (h2h !== 0) return h2h;

      return a.seedOrder - b.seedOrder;
    });

    const hasKnockoutStage = knockoutMatches.length > 0;
    const qualificationSlots = hasKnockoutStage ? Math.min(4, standings.length) : 1;

    standings.forEach((row, index) => {
      row.rank = index + 1;
      row.isQualified = index < qualificationSlots;
    });

    await manager.save(EventStanding, standings);

    // Jika seluruh laga fase klasemen selesai dan ada babak gugur, isi otomatis Semifinal Top 4
    const isGroupStageDone =
      groupMatches.length > 0 &&
      groupMatches.every((m) => m.status === 'FINISHED' || m.status === 'CANCELLED');

    if (isGroupStageDone && hasKnockoutStage) {
      await this.seedKnockoutFromStandings(eventId, standings, manager);
    }
  }

  /**
   * Memetakan Top 4 Klasemen ke Semifinal 1 (#1 vs #4) dan Semifinal 2 (#2 vs #3).
   */
  async seedKnockoutFromStandings(
    eventId: string,
    orderedStandings?: EventStanding[],
    externalManager?: EntityManager,
    manualTop4Ids?: [string, string, string, string],
  ): Promise<void> {
    const run = async (manager: EntityManager) => {
      const standings =
        orderedStandings ??
        (await manager.find(EventStanding, {
          where: { eventId },
          order: { rank: 'ASC' },
        }));

      const matches = await manager.find(Match, {
        where: { eventId },
        order: { matchNumber: 'ASC' },
      });

      // Jika EO meng-override manual Top 4 -> pakai perilaku lama
      if (manualTop4Ids && manualTop4Ids.length === 4) {
        const sf1 = matches.find((m) => (m.roundLabel || '').toUpperCase().includes('SEMIFINAL 1'));
        const sf2 = matches.find((m) => (m.roundLabel || '').toUpperCase().includes('SEMIFINAL 2'));

        if (sf1 && sf1.status === 'SCHEDULED') {
          sf1.homeTeamId = manualTop4Ids[0];
          sf1.awayTeamId = manualTop4Ids[3];
          await manager.save(Match, sf1);
        }

        if (sf2 && sf2.status === 'SCHEDULED') {
          sf2.homeTeamId = manualTop4Ids[1];
          sf2.awayTeamId = manualTop4Ids[2];
          await manager.save(Match, sf2);
        }
        return;
      }

      const groupMatches = matches.filter((m) => !this.isKnockoutMatch(m.roundLabel));

      // Kelompokkan standings per grup berdasarkan groupName pada match fase grup
      const groupNamesSet = new Set<string>();
      for (const m of groupMatches) {
        if (m.groupName) groupNamesSet.add(m.groupName);
      }
      const sortedGroupNames = Array.from(groupNamesSet).sort();

      // Jika SINGLE GROUP (tidak ada groupName / hanya 1 grup) -> pakai logika Top 4 global
      if (sortedGroupNames.length <= 1) {
        const top4 = standings.slice(0, 4).map((s) => s.teamId);
        if (top4.length < 4) return;

        const sf1 = matches.find((m) => (m.roundLabel || '').toUpperCase().includes('SEMIFINAL 1'));
        const sf2 = matches.find((m) => (m.roundLabel || '').toUpperCase().includes('SEMIFINAL 2'));

        if (sf1 && sf1.status === 'SCHEDULED') {
          sf1.homeTeamId = top4[0]; // Rank #1
          sf1.awayTeamId = top4[3]; // Rank #4
          await manager.save(Match, sf1);
        }

        if (sf2 && sf2.status === 'SCHEDULED') {
          sf2.homeTeamId = top4[1]; // Rank #2
          sf2.awayTeamId = top4[2]; // Rank #3
          await manager.save(Match, sf2);
        }
        return;
      }

      // MULTI-GROUP (2 grup, 4 grup, dst.): susun klasemen per grup lalu cocokkan placeholder
      const groupStandingsMap = new Map<string, EventStanding[]>();
      for (const gName of sortedGroupNames) {
        const teamIds = new Set<string>();
        for (const m of groupMatches) {
          if (m.groupName === gName) {
            if (m.homeTeamId) teamIds.add(m.homeTeamId);
            if (m.awayTeamId) teamIds.add(m.awayTeamId);
          }
        }

        const gRows = standings
          .filter((s) => teamIds.has(s.teamId))
          .sort((a, b) => {
            if (b.points !== a.points) return b.points - a.points;
            if (b.goalDifference !== a.goalDifference) {
              return b.goalDifference - a.goalDifference;
            }
            if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;

            const h2h = this.compareHeadToHead(a.teamId, b.teamId, groupMatches);
            if (h2h !== 0) return h2h;

            return a.seedOrder - b.seedOrder;
          });

        groupStandingsMap.set(gName, gRows);
      }

      const resolveTeamFromPlaceholder = (placeholder?: string | null): string | null => {
        if (!placeholder) return null;
        const text = placeholder.trim();

        const juaraMatch = text.match(/^Juara Grup ([A-Z])$/i);
        if (juaraMatch) {
          return groupStandingsMap.get(juaraMatch[1].toUpperCase())?.[0]?.teamId ?? null;
        }

        const runnerUpMatch = text.match(/^Runner-up Grup ([A-Z])$/i);
        if (runnerUpMatch) {
          return groupStandingsMap.get(runnerUpMatch[1].toUpperCase())?.[1]?.teamId ?? null;
        }

        return null;
      };

      for (const m of matches) {
        if (!this.isKnockoutMatch(m.roundLabel)) continue;
        if (m.status !== 'SCHEDULED') continue;

        const homeId = resolveTeamFromPlaceholder(m.homePlaceholder);
        const awayId = resolveTeamFromPlaceholder(m.awayPlaceholder);

        if (homeId || awayId) {
          if (homeId) m.homeTeamId = homeId;
          if (awayId) m.awayTeamId = awayId;
          await manager.save(Match, m);
        }
      }
    };

    if (externalManager) {
      await run(externalManager);
    } else {
      await this.dataSource.transaction(run);
    }
  }

  /**
   * Meneruskan pemenang Semifinal ke Final (dan tim kalah ke Perebutan Juara 3 jika aktif).
   */
  public async advanceKnockoutWinner(
    eventId: string,
    finishedMatch: Match,
    penaltyWinner: MatchSide | undefined,
    manager: EntityManager,
  ): Promise<void> {
    const label = (finishedMatch.roundLabel || '').toUpperCase();
    const isSf1 = label.includes('SEMIFINAL 1');
    const isSf2 = label.includes('SEMIFINAL 2');

    if (!isSf1 && !isSf2) return;

    const hs = finishedMatch.homeScore ?? 0;
    const as = finishedMatch.awayScore ?? 0;

    let winnerId: string | null = null;
    let loserId: string | null = null;

    if (hs > as || (hs === as && penaltyWinner === MatchSide.HOME)) {
      winnerId = finishedMatch.homeTeamId;
      loserId = finishedMatch.awayTeamId;
    } else if (as > hs || (hs === as && penaltyWinner === MatchSide.AWAY)) {
      winnerId = finishedMatch.awayTeamId;
      loserId = finishedMatch.homeTeamId;
    }

    if (!winnerId || !loserId) return;

    const matches = await manager.find(Match, {
      where: { eventId },
      order: { matchNumber: 'ASC' },
    });

    const finalMatch = matches.find((m) => (m.roundLabel || '').toUpperCase() === 'FINAL');
    const thirdPlaceMatch = matches.find((m) =>
      (m.roundLabel || '').toUpperCase().includes('PEREBUTAN JUARA 3'),
    );

    if (finalMatch && finalMatch.status === 'SCHEDULED') {
      if (isSf1) finalMatch.homeTeamId = winnerId;
      if (isSf2) finalMatch.awayTeamId = winnerId;
      await manager.save(Match, finalMatch);
    }

    if (thirdPlaceMatch && thirdPlaceMatch.status === 'SCHEDULED') {
      if (isSf1) thirdPlaceMatch.homeTeamId = loserId;
      if (isSf2) thirdPlaceMatch.awayTeamId = loserId;
      await manager.save(Match, thirdPlaceMatch);
    }
  }

  private compareHeadToHead(teamAId: string, teamBId: string, finishedMatches: Match[]): number {
    let pointsA = 0;
    let pointsB = 0;
    let gdA = 0;

    for (const m of finishedMatches) {
      const isAvsB = m.homeTeamId === teamAId && m.awayTeamId === teamBId;
      const isBvsA = m.homeTeamId === teamBId && m.awayTeamId === teamAId;
      if (!isAvsB && !isBvsA) continue;

      const scoreA = isAvsB ? (m.homeScore ?? 0) : (m.awayScore ?? 0);
      const scoreB = isAvsB ? (m.awayScore ?? 0) : (m.homeScore ?? 0);

      gdA += scoreA - scoreB;
      if (scoreA > scoreB) pointsA += 3;
      else if (scoreB > scoreA) pointsB += 3;
      else {
        pointsA += 1;
        pointsB += 1;
      }
    }

    if (pointsB !== pointsA) return pointsB - pointsA;
    if (gdA !== 0) return -gdA;
    return 0;
  }

  /**
   * Endpoint publik: mengambil tabel klasemen & status kelolosan Top 4.
   */
  async getEventStandings(eventId: string): Promise<EventStandingsResponse> {
    const standings = await this.standingRepo.find({
      where: { eventId },
      relations: {
        team: true,
      },
      order: { rank: 'ASC' },
    });

    const matches = await this.matchRepo.find({
      where: { eventId },
      order: { matchNumber: 'ASC' },
    });

    const groupMatches = matches.filter(
      (m) => !this.isKnockoutMatch(m.roundLabel) && m.status !== 'DRAFT',
    );
    const knockoutMatches = matches.filter(
      (m) => this.isKnockoutMatch(m.roundLabel) && m.status !== 'DRAFT',
    );

    const finishedGroupMatches = groupMatches.filter(
      (m) => m.status === 'FINISHED' && m.homeTeamId && m.awayTeamId,
    );

    const liveGroupMatches = groupMatches.filter(
      (m) => m.status === 'LIVE' && m.homeTeamId && m.awayTeamId,
    );

    // Map poin live sementara tiap tim yang sedang bertanding
    const livePointsMap = new Map<string, number>();
    for (const m of liveGroupMatches) {
      const hs = m.homeScore ?? 0;
      const as = m.awayScore ?? 0;
      if (hs > as) {
        livePointsMap.set(m.homeTeamId!, 3);
        livePointsMap.set(m.awayTeamId!, 0);
      } else if (hs < as) {
        livePointsMap.set(m.homeTeamId!, 0);
        livePointsMap.set(m.awayTeamId!, 3);
      } else {
        livePointsMap.set(m.homeTeamId!, 1);
        livePointsMap.set(m.awayTeamId!, 1);
      }
    }

    // Hitung peringkat sebelum laga LIVE berlangsung (settledRank) untuk indikator naik/turun
    const settledMap = new Map<string, { pts: number; gd: number; gf: number; seed: number }>();
    for (const s of standings) {
      settledMap.set(s.teamId, { pts: 0, gd: 0, gf: 0, seed: s.seedOrder });
    }
    for (const m of finishedGroupMatches) {
      const h = settledMap.get(m.homeTeamId!);
      const a = settledMap.get(m.awayTeamId!);
      if (!h || !a) continue;
      const hs = m.homeScore ?? 0;
      const as = m.awayScore ?? 0;
      h.gf += hs;
      h.gd += hs - as;
      a.gf += as;
      a.gd += as - hs;
      if (hs > as) h.pts += 3;
      else if (hs < as) a.pts += 3;
      else {
        h.pts += 1;
        a.pts += 1;
      }
    }

    const settledSorted = [...standings].sort((a, b) => {
      const sa = settledMap.get(a.teamId)!;
      const sb = settledMap.get(b.teamId)!;
      if (sb.pts !== sa.pts) return sb.pts - sa.pts;
      if (sb.gd !== sa.gd) return sb.gd - sa.gd;
      if (sb.gf !== sa.gf) return sb.gf - sa.gf;
      return sa.seed - sb.seed;
    });
    const settledRankMap = new Map<string, number>();
    settledSorted.forEach((s, idx) => settledRankMap.set(s.teamId, idx + 1));

    const liveTeamIds = new Set<string>();
    for (const m of liveGroupMatches) {
      if (m.homeTeamId) liveTeamIds.add(m.homeTeamId);
      if (m.awayTeamId) liveTeamIds.add(m.awayTeamId);
    }

    const isKnockoutSeeded = knockoutMatches.some(
      (m) => Boolean(m.homeTeamId) || Boolean(m.awayTeamId),
    );

    const rows: StandingRowResponse[] = standings.map((s) => {
      // Ambil 5 hasil terakhir (Form) tim pada fase klasemen
      const teamMatches = finishedGroupMatches.filter(
        (m) => m.homeTeamId === s.teamId || m.awayTeamId === s.teamId,
      );
      const form: ('W' | 'D' | 'L')[] = teamMatches.slice(-5).map((m) => {
        const isHome = m.homeTeamId === s.teamId;
        const myScore = isHome ? (m.homeScore ?? 0) : (m.awayScore ?? 0);
        const oppScore = isHome ? (m.awayScore ?? 0) : (m.homeScore ?? 0);
        if (myScore > oppScore) return 'W';
        if (myScore < oppScore) return 'L';
        return 'D';
      });

      // Di dalam standings.map((s) => ...):
      const settledRank = settledRankMap.get(s.teamId) ?? s.rank;
      const rankDelta = liveGroupMatches.length > 0 ? settledRank - s.rank : 0;

      return {
        id: s.id,
        rank: s.rank,
        rankDelta,
        teamId: s.teamId,
        teamName: s.team?.name ?? 'Tim',
        teamSlug: s.team?.publicSlug ?? null,
        teamLogoUrl: s.team?.logoUrl ?? null,
        teamType: s.team?.teamType ?? null,
        played: s.played,
        won: s.won,
        drawn: s.drawn,
        lost: s.lost,
        goalsFor: s.goalsFor,
        goalsAgainst: s.goalsAgainst,
        goalDifference: s.goalDifference,
        points: s.points,
        isQualified: s.isQualified,
        isPlayingLive: livePointsMap.has(s.teamId),
        liveMatchPoints: livePointsMap.get(s.teamId) ?? null,
        form,
      };
    });

    // Kelompokkan tim ke grup masing-masing berdasarkan groupName pada match fase grup
    const groupNamesSet = new Set<string>();
    for (const m of groupMatches) {
      if (m.groupName) groupNamesSet.add(m.groupName);
    }

    const sortedGroupNames = Array.from(groupNamesSet).sort();
    const groupCount = sortedGroupNames.length > 1 ? sortedGroupNames.length : 1;
    const qualificationSlots =
      knockoutMatches.length > 0 ? (groupCount > 1 ? 2 : Math.min(4, standings.length)) : 1;

    const groupStandings =
      sortedGroupNames.length > 1
        ? sortedGroupNames.map((gName) => {
            const gMatches = groupMatches.filter((m) => m.groupName === gName);
            const teamIdsInGroup = new Set<string>();
            for (const m of gMatches) {
              if (m.homeTeamId) teamIdsInGroup.add(m.homeTeamId);
              if (m.awayTeamId) teamIdsInGroup.add(m.awayTeamId);
            }

            const gRows = rows
              .filter((r) => teamIdsInGroup.has(r.teamId))
              .sort((a, b) => {
                if (b.points !== a.points) return b.points - a.points;
                if (b.goalDifference !== a.goalDifference)
                  return b.goalDifference - a.goalDifference;
                if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
                return a.rank - b.rank;
              })
              .map((r, idx) => ({ ...r, rank: idx + 1 }));

            return {
              groupName: gName,
              standings: gRows,
            };
          })
        : undefined;

    return {
      eventId,
      hasStandings: rows.length > 0,
      qualificationSlots,
      totalGroupMatches: groupMatches.length,
      completedGroupMatches: finishedGroupMatches.length,
      isGroupStageCompleted:
        groupMatches.length > 0 && finishedGroupMatches.length === groupMatches.length,
      isKnockoutSeeded,
      standings: rows,
      groupStandings,
    };
  }

  async getEventKnockoutBracket(eventId: string): Promise<EventKnockoutBracketResponse> {
    // 1. Validasi keberadaan event
    const event = await this.eventRepo.findOne({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event tidak ditemukan.');
    }

    // Pastikan slot pemenang babak gugur tersinkron sebelum query
    await this.propagateKnockoutWinners(eventId);

    // 2. Ambil seluruh match terlebih dahulu untuk memisahkan fase grup vs gugur
    const matches = await this.matchRepo.find({
      where: { eventId },
      relations: {
        homeTeam: true,
        awayTeam: true,
      },
      order: { matchNumber: 'ASC' },
    });

    const groupMatches = matches.filter((m) => !this.isKnockoutMatch(m.roundLabel));
    const knockoutMatches = matches.filter((m) => this.isKnockoutMatch(m.roundLabel));

    const hasGroupStage = groupMatches.length > 0;
    const hasKnockoutStage = knockoutMatches.length > 0;

    // 3. Early return jika Mode 1 (Trofeo) atau Mode 2 (Liga Penuh)
    if (!hasKnockoutStage) {
      return {
        eventId: event.id,
        eventName: event.title,
        hasGroupStage,
        hasKnockoutStage: false,
        isKnockoutReady: false,
        hasLiveKnockoutMatch: false,
        roundOf16: [],
        quarterfinals: [],
        semifinals: [],
        thirdPlace: null,
        grandFinal: null,
        champion: null,
      };
    }

    // 4. Ambil seed rank klasemen hanya jika turnamen memiliki fase grup (Mode 4)
    const seedRankMap = new Map<string, number>();
    if (hasGroupStage) {
      const standings = await this.standingRepo.find({
        where: { eventId },
        order: { rank: 'ASC' },
      });
      for (const s of standings) {
        seedRankMap.set(s.teamId, s.rank);
      }
    }

    // 5. Klasifikasikan ronde babak gugur secara berurutan (anti-bentrok regex)
    const assignedIds = new Set<string>();

    const r16Raw = knockoutMatches.filter((m) => {
      if (/16 BESAR|ROUND OF 16|R16/i.test(m.roundLabel)) {
        assignedIds.add(m.id);
        return true;
      }
      return false;
    });

    const qfRaw = knockoutMatches.filter((m) => {
      if (!assignedIds.has(m.id) && /PEREMPAT FINAL|QUARTER\s*FINAL|QF/i.test(m.roundLabel)) {
        assignedIds.add(m.id);
        return true;
      }
      return false;
    });

    const sfRaw = knockoutMatches.filter((m) => {
      if (!assignedIds.has(m.id) && /SEMI\s*FINAL|SF/i.test(m.roundLabel)) {
        assignedIds.add(m.id);
        return true;
      }
      return false;
    });

    const thirdRaw =
      knockoutMatches.find((m) => {
        if (!assignedIds.has(m.id) && /JUARA 3|3RD|THIRD/i.test(m.roundLabel)) {
          assignedIds.add(m.id);
          return true;
        }
        return false;
      }) ?? null;

    const finalRaw =
      knockoutMatches.find((m) => !assignedIds.has(m.id) && /FINAL/i.test(m.roundLabel)) ?? null;

    // 6. Helper mapper node pertandingan
    const resolveMatchTime = (m: Match): string | null => {
      const rec = m as unknown as {
        kickoffTime?: string | Date | null;
        scheduledAt?: string | Date | null;
        startTime?: string | Date | null;
        matchTime?: string | null;
        time?: string | null;
      };

      const raw =
        rec.kickoffTime ?? rec.scheduledAt ?? rec.startTime ?? rec.matchTime ?? rec.time ?? null;

      if (!raw) return null;
      if (typeof raw === 'string' && /^\d{2}:\d{2}/.test(raw)) {
        return raw.slice(0, 5);
      }

      const dt = new Date(raw);
      if (Number.isNaN(dt.getTime())) return String(raw);

      return dt
        .toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'Asia/Jakarta',
        })
        .replace('.', ':');
    };

    const downstreamTeamIds = new Set<string>();
    for (const km of knockoutMatches) {
      if (km.homeTeamId) downstreamTeamIds.add(km.homeTeamId);
      if (km.awayTeamId) downstreamTeamIds.add(km.awayTeamId);
    }

    const resolveWinnerId = (m: Match): string | null => {
      if (m.status !== 'FINISHED') return null;
      if (m.homeScore == null || m.awayScore == null) return null;
      if (m.homeScore > m.awayScore) return m.homeTeamId ?? null;
      if (m.awayScore > m.homeScore) return m.awayTeamId ?? null;

      // Jika skor waktu normal imbang (selesai via adu penalti di Skor Cepat),
      // cek tim mana yang lolos ke match berikutnya (terutama untuk Semifinal -> Final)
      if (!/FINAL/i.test(m.roundLabel) || /SEMI|QUARTER|PEREMPAT/i.test(m.roundLabel)) {
        const nextMatches = knockoutMatches.filter(
          (other) => other.matchNumber > m.matchNumber && !/JUARA 3|3RD/i.test(other.roundLabel),
        );
        for (const next of nextMatches) {
          if (
            m.homeTeamId &&
            (next.homeTeamId === m.homeTeamId || next.awayTeamId === m.homeTeamId)
          ) {
            return m.homeTeamId;
          }
          if (
            m.awayTeamId &&
            (next.homeTeamId === m.awayTeamId || next.awayTeamId === m.awayTeamId)
          ) {
            return m.awayTeamId;
          }
        }
      }

      return null;
    };

    const mapNode = (
      m: Match,
      stageLabel: string,
      includeSeedRank: boolean,
    ): KnockoutMatchNodeDto => ({
      id: m.id,
      matchNumber: m.matchNumber,
      round: m.roundLabel,
      stageLabel,
      time: resolveMatchTime(m),
      pitch: m.pitchName ?? null,
      status: m.status,
      isVerifiedStats: Boolean((m as unknown as { isVerifiedStats?: boolean }).isVerifiedStats),
      homeTeamId: m.homeTeamId ?? null,
      homeTeamName: m.homeTeam?.name ?? m.homePlaceholder ?? 'TBD',
      homeTeamLogo: m.homeTeam?.logoUrl ?? null,
      homeSeedRank:
        includeSeedRank && m.homeTeamId ? (seedRankMap.get(m.homeTeamId) ?? null) : null,
      homeScore: m.homeScore ?? null,
      awayTeamId: m.awayTeamId ?? null,
      awayTeamName: m.awayTeam?.name ?? m.awayPlaceholder ?? 'TBD',
      awayTeamLogo: m.awayTeam?.logoUrl ?? null,
      awaySeedRank:
        includeSeedRank && m.awayTeamId ? (seedRankMap.get(m.awayTeamId) ?? null) : null,
      awayScore: m.awayScore ?? null,
      winnerTeamId: resolveWinnerId(m),
    });

    // Seed rank hanya dipasang pada babak gugur paling awal yang menerima tim dari grup
    const isR16Entry = hasGroupStage && r16Raw.length > 0;
    const isQfEntry = hasGroupStage && r16Raw.length === 0 && qfRaw.length > 0;
    const isSfEntry =
      hasGroupStage && r16Raw.length === 0 && qfRaw.length === 0 && sfRaw.length > 0;

    const roundOf16 = r16Raw.map((m, idx) => mapNode(m, `16 BESAR #${idx + 1}`, isR16Entry));
    const quarterfinals = qfRaw.map((m, idx) => mapNode(m, `QF ${idx + 1}`, isQfEntry));
    const semifinals = sfRaw.map((m, idx) => mapNode(m, `SF ${idx + 1}`, isSfEntry));
    const thirdPlace = thirdRaw ? mapNode(thirdRaw, 'PEREBUTAN JUARA 3', false) : null;
    const grandFinal = finalRaw ? mapNode(finalRaw, 'GRAND FINAL', false) : null;

    // 7. Evaluasi kesiapan tab & status live
    // Mode 3 (!hasGroupStage): langsung siap tampil sejak jadwal terbit
    // Mode 4 (hasGroupStage): tampil setelah minimal 1 slot knockout terisi tim
    const isKnockoutReady = !hasGroupStage
      ? true
      : knockoutMatches.some(
          (m) =>
            Boolean(m.homeTeamId) ||
            Boolean(m.awayTeamId) ||
            m.status === 'LIVE' ||
            m.status === 'FINISHED',
        );

    const hasLiveKnockoutMatch = knockoutMatches.some((m) => m.status === 'LIVE');

    // 8. Tentukan Champion jika Grand Final sudah selesai
    let champion: KnockoutChampionDto | null = null;
    if (grandFinal && grandFinal.status === 'FINISHED' && grandFinal.winnerTeamId) {
      const isHomeWinner = grandFinal.winnerTeamId === grandFinal.homeTeamId;
      champion = {
        teamId: grandFinal.winnerTeamId,
        teamName: isHomeWinner ? grandFinal.homeTeamName : grandFinal.awayTeamName,
        teamLogo: isHomeWinner ? grandFinal.homeTeamLogo : grandFinal.awayTeamLogo,
        finalScore: `${grandFinal.homeScore ?? 0} - ${grandFinal.awayScore ?? 0}`,
      };
    }

    return {
      eventId: event.id,
      eventName: event.title,
      hasGroupStage,
      hasKnockoutStage: true,
      isKnockoutReady,
      hasLiveKnockoutMatch,
      roundOf16,
      quarterfinals,
      semifinals,
      thirdPlace,
      grandFinal,
      champion,
    };
  }

  /**
   * Sinkronkan otomatis tim yang lolos dari babak gugur sebelumnya
   * berdasarkan placeholder "PEMENANG MATCH #X" atau "KALAH MATCH #X".
   */
  async propagateKnockoutWinners(eventId: string, manager?: EntityManager): Promise<void> {
    const repo = manager ? manager.getRepository(Match) : this.matchRepo;

    const matches = await repo.find({
      where: { eventId },
      order: { matchNumber: 'ASC' },
    });

    const knockoutMatches = matches.filter((m) => this.isKnockoutMatch(m.roundLabel));
    if (knockoutMatches.length === 0) return;

    const matchByNumber = new Map<number, Match>();
    for (const m of matches) {
      matchByNumber.set(m.matchNumber, m);
    }

    const resolveOutcome = (
      sourceMatch: Match,
    ): { winnerId: string | null; loserId: string | null } => {
      if (sourceMatch.status !== 'FINISHED') {
        return { winnerId: null, loserId: null };
      }
      if (!sourceMatch.homeTeamId || !sourceMatch.awayTeamId) {
        return { winnerId: null, loserId: null };
      }

      const hs = sourceMatch.homeScore ?? 0;
      const as = sourceMatch.awayScore ?? 0;

      if (hs > as) {
        return {
          winnerId: sourceMatch.homeTeamId,
          loserId: sourceMatch.awayTeamId,
        };
      }
      if (as > hs) {
        return {
          winnerId: sourceMatch.awayTeamId,
          loserId: sourceMatch.homeTeamId,
        };
      }

      // Cek skor adu penalti jika waktu normal imbang
      const pen = sourceMatch as unknown as {
        homePenaltyScore?: number | null;
        awayPenaltyScore?: number | null;
      };
      if (pen.homePenaltyScore != null && pen.awayPenaltyScore != null) {
        if (pen.homePenaltyScore > pen.awayPenaltyScore) {
          return {
            winnerId: sourceMatch.homeTeamId,
            loserId: sourceMatch.awayTeamId,
          };
        }
        if (pen.awayPenaltyScore > pen.homePenaltyScore) {
          return {
            winnerId: sourceMatch.awayTeamId,
            loserId: sourceMatch.homeTeamId,
          };
        }
      }

      return { winnerId: null, loserId: null };
    };

    const resolveSlotTeamId = (
      placeholder: string | null | undefined,
    ): string | null | undefined => {
      if (!placeholder) return undefined;

      const winMatch = placeholder.match(/(?:PEMENANG|WINNER)\s*MATCH\s*#?(\d+)/i);
      if (winMatch) {
        const sourceNum = Number(winMatch[1]);
        const source = matchByNumber.get(sourceNum);
        return source ? resolveOutcome(source).winnerId : null;
      }

      const loseMatch = placeholder.match(/(?:KALAH|LOSER)\s*MATCH\s*#?(\d+)/i);
      if (loseMatch) {
        const sourceNum = Number(loseMatch[1]);
        const source = matchByNumber.get(sourceNum);
        return source ? resolveOutcome(source).loserId : null;
      }

      return undefined; // Bukan placeholder match (misal PERINGKAT #1 KLASEMEN)
    };

    const toUpdate: Match[] = [];

    for (const target of knockoutMatches) {
      let changed = false;

      const resolvedHome = resolveSlotTeamId(target.homePlaceholder);
      if (resolvedHome !== undefined && target.homeTeamId !== resolvedHome) {
        target.homeTeamId = resolvedHome;
        changed = true;
      }

      const resolvedAway = resolveSlotTeamId(target.awayPlaceholder);
      if (resolvedAway !== undefined && target.awayTeamId !== resolvedAway) {
        target.awayTeamId = resolvedAway;
        changed = true;
      }

      if (changed) {
        toUpdate.push(target);
      }
    }

    if (toUpdate.length > 0) {
      await repo.save(toUpdate);
    }
  }

  /**
   * Sinkronkan status Event induk berdasarkan progres pertandingan:
   * - PUBLISHED -> LIVE saat laga pertama dimulai
   * - LIVE / PUBLISHED -> COMPLETED saat seluruh laga dalam event selesai
   */
  async syncParentEventStatus(
    eventOrId: Event | string,
    latestMatchStatus: MatchStatus,
    manager?: EntityManager,
  ): Promise<void> {
    const eventRepo = manager ? manager.getRepository(Event) : this.eventRepo;
    const matchRepo = manager ? manager.getRepository(Match) : this.matchRepo;

    const event =
      typeof eventOrId === 'string'
        ? await eventRepo.findOne({ where: { id: eventOrId } })
        : eventOrId;

    if (!event) return;

    if (latestMatchStatus === MatchStatus.LIVE && event.status === EventStatus.PUBLISHED) {
      event.status = EventStatus.LIVE;
      await eventRepo.save(event);
      return;
    }

    if (
      latestMatchStatus === MatchStatus.FINISHED &&
      event.status !== EventStatus.COMPLETED &&
      event.status !== EventStatus.CANCELLED
    ) {
      const allMatches = await matchRepo.find({
        where: { eventId: event.id },
        select: { id: true, status: true },
      });

      const isAllCompleted =
        allMatches.length > 0 &&
        allMatches.every(
          (m) => m.status === MatchStatus.FINISHED || m.status === MatchStatus.CANCELLED,
        );

      if (isAllCompleted) {
        event.status = EventStatus.COMPLETED;
        await eventRepo.save(event);
      }
    }
  }

  getCurrentMatchMinute = (m: Match): number => {
    let totalSeconds = m.elapsedSecondsBeforePause ?? 0;
    if (m.periodStartedAt) {
      totalSeconds += Math.max(0, Math.floor((Date.now() - m.periodStartedAt.getTime()) / 1000));
    }
    if (totalSeconds === 0) return 0;
    return Math.max(1, Math.floor(totalSeconds / 60) + 1);
  };
}
