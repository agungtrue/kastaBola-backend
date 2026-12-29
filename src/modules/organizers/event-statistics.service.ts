import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Match } from '../matches/entities/match.entity.js';
import { MatchEvent } from '../matches/entities/match-event.entity.js';
import { MatchLineup } from '../matches/entities/match-lineup.entity.js';
import {
  CardType,
  MatchEventType,
  PlayerPosition,
  TeamSide,
} from '../../common/enums/identity.enum.js';
import {
  EventStatisticsResponse,
  LeaderboardItemResponse,
  MvpLeaderboardItemResponse,
} from './dto/match-engine.dto.js';

interface PlayerAggregate {
  playerId: string;
  playerName: string;
  playerSlug: string | null;
  avatarUrl: string | null;
  teamId: string;
  teamName: string;
  teamSlug: string | null;
  appearances: number;
  wins: number;
  cleanSheets: number;
  goals: number;
  ownGoals: number;
  assists: number;
  saves: number;
  blocks: number;
  yellowCards: number;
  redCards: number;
}

@Injectable()
export class EventStatisticsService {
  constructor(
    @InjectRepository(Match)
    private readonly matchRepo: Repository<Match>,
    @InjectRepository(MatchEvent)
    private readonly matchEventRepo: Repository<MatchEvent>,
    @InjectRepository(MatchLineup)
    private readonly lineupRepo: Repository<MatchLineup>,
  ) {}

  async getEventStatistics(eventId: string): Promise<EventStatisticsResponse> {
    const matches = await this.matchRepo.find({
      where: { eventId },
      relations: {
        homeTeam: true,
        awayTeam: true,
        homeSquad: true,
        awaySquad: true,
      },
    });

    const activeMatches = matches.filter((m) => m.status === 'LIVE' || m.status === 'FINISHED');
    const verifiedMatchesCount = activeMatches.filter((m) => m.isVerifiedStats).length;

    if (activeMatches.length === 0) {
      return {
        eventId,
        verifiedMatchesCount: 0,
        mvpLeaderboard: [],
        topScorers: [],
        topAssists: [],
        topGoalkeepers: [],
        topDefenders: [],
        discipline: [],
      };
    }

    const matchIds = activeMatches.map((m) => m.id);
    const matchMap = new Map(activeMatches.map((m) => [m.id, m]));

    const [lineups, events] = await Promise.all([
      this.lineupRepo.find({
        where: { matchId: In(matchIds) },
        relations: {
          player: true,
          team: true,
          squad: true,
        },
      }),
      this.matchEventRepo.find({
        where: { matchId: In(matchIds) },
        relations: {
          scorer: true,
          assist: true,
          targetPlayer: true,
        },
      }),
    ]);

    const playerMap = new Map<string, PlayerAggregate>();

    const ensurePlayer = (
      playerId: string,
      playerObj:
        | {
            fullName?: string;
            name?: string;
            nickname?: string | null;
            avatarUrl?: string | null;
          }
        | null
        | undefined,
      teamObj: { id?: string; name?: string; publicSlug?: string | null } | null | undefined,
    ): PlayerAggregate => {
      let existing = playerMap.get(playerId);
      if (!existing) {
        existing = {
          playerId,
          playerName: playerObj?.fullName ?? playerObj?.name ?? 'Pemain',
          playerSlug: playerObj?.nickname ?? null,
          avatarUrl: playerObj?.avatarUrl ?? null,
          teamId: teamObj?.id ?? '',
          teamName: teamObj?.name ?? 'Tim',
          teamSlug: teamObj?.publicSlug ?? null,
          appearances: 0,
          wins: 0,
          cleanSheets: 0,
          goals: 0,
          ownGoals: 0,
          assists: 0,
          saves: 0,
          blocks: 0,
          yellowCards: 0,
          redCards: 0,
        };
        playerMap.set(playerId, existing);
      } else {
        if (!existing.playerSlug && playerObj?.nickname) {
          existing.playerSlug = playerObj.nickname;
        }
        if (!existing.teamSlug && teamObj?.publicSlug) {
          existing.teamSlug = teamObj.publicSlug;
        }
      }
      return existing;
    };

    // 1. Hitung penampilan, kemenangan tim, dan clean sheet (GK/DF) dari MatchLineup
    for (const l of lineups) {
      const sideObj = l.team ?? l.squad;
      const agg = ensurePlayer(l.playerId, l.player, sideObj);
      agg.appearances += 1;

      const match = matchMap.get(l.matchId);
      if (match && match.status === 'FINISHED') {
        const hs = match.homeScore ?? 0;
        const as = match.awayScore ?? 0;
        const isHome = l.teamId
          ? l.teamId === match.homeTeamId
          : Boolean(l.squadId && l.squadId === match.homeSquadId);
        const isAway = l.teamId
          ? l.teamId === match.awayTeamId
          : Boolean(l.squadId && l.squadId === match.awaySquadId);

        if ((isHome && hs > as) || (isAway && as > hs)) {
          agg.wins += 1;
        }

        const isDefensiveRole =
          l.position === PlayerPosition.GK || l.position === PlayerPosition.DF;
        if (isDefensiveRole && ((isHome && as === 0) || (isAway && hs === 0))) {
          agg.cleanSheets += 1;
        }
      }
    }

    // 2. Akumulasi kejadian dari MatchEvent
    for (const ev of events) {
      const match = matchMap.get(ev.matchId);
      const teamObj =
        ev.teamSide === TeamSide.HOME
          ? (match?.homeTeam ?? match?.homeSquad)
          : (match?.awayTeam ?? match?.awaySquad);

      if (ev.type === MatchEventType.GOAL && ev.scorerPlayerId) {
        const scorer = ensurePlayer(ev.scorerPlayerId, ev.scorer, teamObj);
        scorer.goals += 1;

        if (ev.assistPlayerId) {
          const assister = ensurePlayer(ev.assistPlayerId, ev.assist, teamObj);
          assister.assists += 1;
        }
      } else if (ev.type === MatchEventType.OWN_GOAL && ev.scorerPlayerId) {
        const ogPlayer = ensurePlayer(ev.scorerPlayerId, ev.scorer, teamObj);
        ogPlayer.ownGoals += 1;
      } else if (ev.type === MatchEventType.SAVE && ev.targetPlayerId) {
        const gk = ensurePlayer(ev.targetPlayerId, ev.targetPlayer, teamObj);
        gk.saves += 1;
      } else if (ev.type === MatchEventType.BLOCK && ev.targetPlayerId) {
        const def = ensurePlayer(ev.targetPlayerId, ev.targetPlayer, teamObj);
        def.blocks += 1;
      } else if (ev.type === MatchEventType.CARD && ev.targetPlayerId) {
        const carded = ensurePlayer(ev.targetPlayerId, ev.targetPlayer, teamObj);
        if (ev.cardType === CardType.RED) carded.redCards += 1;
        else carded.yellowCards += 1;
      }
    }

    const allPlayers = Array.from(playerMap.values());

    const calcMvpPoints = (p: PlayerAggregate): number => {
      const raw =
        p.goals * 5 +
        p.assists * 3 +
        p.saves * 2 +
        p.blocks * 2 +
        p.cleanSheets * 3 +
        p.wins * 2 -
        p.ownGoals * 2 -
        p.yellowCards * 1 -
        p.redCards * 4;
      return Math.max(0, raw);
    };

    const mvpLeaderboard: MvpLeaderboardItemResponse[] = allPlayers
      .map((p) => ({ ...p, mvpPoints: calcMvpPoints(p) }))
      .filter((p) => p.mvpPoints > 0)
      .sort((a, b) => {
        if (b.mvpPoints !== a.mvpPoints) return b.mvpPoints - a.mvpPoints;
        if (b.wins !== a.wins) return b.wins - a.wins;
        const bContrib = b.goals + b.assists;
        const aContrib = a.goals + a.assists;
        if (bContrib !== aContrib) return bContrib - aContrib;
        if (a.appearances !== b.appearances) return a.appearances - b.appearances;
        return a.playerName.localeCompare(b.playerName);
      })
      .slice(0, 15)
      .map((p, index) => ({
        rank: index + 1,
        playerId: p.playerId,
        playerName: p.playerName,
        playerSlug: p.playerSlug,
        avatarUrl: p.avatarUrl,
        teamId: p.teamId,
        teamName: p.teamName,
        teamSlug: p.teamSlug,
        appearances: p.appearances,
        count: p.mvpPoints,
        mvpPoints: p.mvpPoints,
        goals: p.goals,
        assists: p.assists,
        saves: p.saves,
        blocks: p.blocks,
        wins: p.wins,
        cleanSheets: p.cleanSheets,
      }));

    const buildLeaderboard = (
      filtered: PlayerAggregate[],
      getPrimary: (p: PlayerAggregate) => number,
      getSecondary?: (p: PlayerAggregate) => number,
    ): LeaderboardItemResponse[] => {
      return filtered
        .sort((a, b) => {
          const diff = getPrimary(b) - getPrimary(a);
          if (diff !== 0) return diff;
          if (getSecondary) {
            const secDiff = getSecondary(b) - getSecondary(a);
            if (secDiff !== 0) return secDiff;
          }
          if (a.appearances !== b.appearances) {
            return a.appearances - b.appearances;
          }
          return a.playerName.localeCompare(b.playerName);
        })
        .slice(0, 15)
        .map((p, index) => ({
          rank: index + 1,
          playerId: p.playerId,
          playerName: p.playerName,
          playerSlug: p.playerSlug,
          avatarUrl: p.avatarUrl,
          teamId: p.teamId,
          teamName: p.teamName,
          teamSlug: p.teamSlug,
          appearances: p.appearances,
          count: getPrimary(p),
          secondaryCount: getSecondary ? getSecondary(p) : undefined,
        }));
    };

    return {
      eventId,
      verifiedMatchesCount,
      mvpLeaderboard,
      topScorers: buildLeaderboard(
        allPlayers.filter((p) => p.goals > 0),
        (p) => p.goals,
        (p) => p.assists,
      ),
      topAssists: buildLeaderboard(
        allPlayers.filter((p) => p.assists > 0),
        (p) => p.assists,
        (p) => p.goals,
      ),
      topGoalkeepers: buildLeaderboard(
        allPlayers.filter((p) => p.saves > 0),
        (p) => p.saves,
        (p) => p.cleanSheets,
      ),
      topDefenders: buildLeaderboard(
        allPlayers.filter((p) => p.blocks > 0),
        (p) => p.blocks,
        (p) => p.cleanSheets,
      ),
      discipline: buildLeaderboard(
        allPlayers.filter((p) => p.yellowCards > 0 || p.redCards > 0),
        (p) => p.yellowCards,
        (p) => p.redCards,
      ),
    };
  }
}
