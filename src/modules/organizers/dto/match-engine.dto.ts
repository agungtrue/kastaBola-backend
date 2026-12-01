import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  CardType,
  MatchEventType,
  PlayerPosition,
  TeamSide,
} from '../../../common/enums/identity.enum.js';

export class LineupPlayerInputDto {
  @IsUUID('4')
  teamId: string;

  @IsUUID('4')
  playerId: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  jerseyNumber?: number | null;

  @IsEnum(PlayerPosition)
  position: PlayerPosition;

  @IsOptional()
  @IsBoolean()
  isCaptain?: boolean;
}

export class SaveMatchLineupsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => LineupPlayerInputDto)
  lineups: LineupPlayerInputDto[];
}

export enum MatchPeriodAction {
  START_1H = 'START_1H',
  HALF_TIME = 'HALF_TIME',
  START_2H = 'START_2H',
  FULL_TIME = 'FULL_TIME',
}

export class UpdateMatchPeriodDto {
  @IsEnum(MatchPeriodAction)
  action: MatchPeriodAction;
}

export class CreateMatchEventDto {
  @IsEnum(TeamSide)
  teamSide: TeamSide; // Tim pemilik pemain yang melakukan aksi

  @Type(() => Number)
  @IsInt()
  @Min(0)
  minute: number;

  @IsEnum(MatchEventType)
  type: MatchEventType;

  @IsOptional()
  @IsEnum(CardType)
  cardType?: CardType; // Wajib jika type === MatchEventType.CARD

  @IsOptional()
  @IsUUID('4')
  playerId?: string; // Pembuat aksi utama (pencetak gol / own goal / kiper save / bek block / penerima kartu)

  @IsOptional()
  @IsUUID('4')
  assistPlayerId?: string; // Opsional jika type === MatchEventType.GOAL
}

export interface LeaderboardItemResponse {
  rank: number;
  playerId: string;
  playerName: string;
  playerSlug: string | null;
  avatarUrl: string | null;
  teamId: string;
  teamName: string;
  teamSlug: string | null;
  appearances: number;
  count: number;
  secondaryCount?: number; // Misal: jumlah assist untuk tie-breaker Top Skor, atau kartu merah di tab Kartu
}

export interface MvpLeaderboardItemResponse extends LeaderboardItemResponse {
  mvpPoints: number;
  goals: number;
  assists: number;
  saves: number;
  blocks: number;
  wins: number;
  cleanSheets: number;
}

export interface EventStatisticsResponse {
  eventId: string;
  verifiedMatchesCount: number;
  mvpLeaderboard: MvpLeaderboardItemResponse[];
  topScorers: LeaderboardItemResponse[];
  topAssists: LeaderboardItemResponse[];
  topGoalkeepers: LeaderboardItemResponse[];
  topDefenders: LeaderboardItemResponse[];
  discipline: LeaderboardItemResponse[];
}