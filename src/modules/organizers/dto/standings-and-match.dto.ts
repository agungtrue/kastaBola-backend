import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  ArrayMinSize,
  ArrayMaxSize,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { MatchStatus } from '../../../common/enums/identity.enum.js';

export enum MatchSide {
  HOME = 'HOME',
  AWAY = 'AWAY',
}

export class UpdateMatchScoreDto {
  @IsEnum(MatchStatus)
  status: MatchStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  homeScore?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  awayScore?: number;

  @IsOptional()
  @IsBoolean()
  isWalkover?: boolean;

  @IsOptional()
  @IsEnum(MatchSide)
  walkoverWinner?: MatchSide;

  @IsOptional()
  @IsEnum(MatchSide)
  penaltyWinner?: MatchSide; // Dipakai jika skor babak gugur imbang & lanjut adu penalti
}

export class SeedKnockoutDto {
  @IsOptional()
  @IsUUID('4', { each: true })
  @ArrayMinSize(4)
  @ArrayMaxSize(4)
  qualifiedTeamIds?: [string, string, string, string]; // Opsional jika EO override urutan [Rank1, Rank2, Rank3, Rank4]
}

export interface StandingRowResponse {
  id: string;
  rank: number;
  rankDelta: number;
  teamId: string;
  teamName: string;
  teamSlug: string | null;
  teamLogoUrl: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  isQualified: boolean;
  form: ('W' | 'D' | 'L')[]; // 5 hasil laga terakhir tim di event ini
  isPlayingLive: boolean;
  liveMatchPoints: number | null;
}

export interface EventStandingsResponse {
  eventId: string;
  hasStandings: boolean;
  qualificationSlots: number;
  totalGroupMatches: number;
  completedGroupMatches: number;
  isGroupStageCompleted: boolean;
  isKnockoutSeeded: boolean;
  standings: StandingRowResponse[];
  groupStandings?: {
    groupName: string; // "A", "B", "C", "D"
    standings: StandingRowResponse[];
  }[];
}