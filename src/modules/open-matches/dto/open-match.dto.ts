import {
  IsUUID,
  IsEnum,
  IsInt,
  Min,
  Max,
  IsOptional,
  IsBoolean,
  IsString,
  MaxLength,
} from 'class-validator';

export enum SquadDraftMode {
  AUTO_SHUFFLE = 'AUTO_SHUFFLE',
  EMPTY = 'EMPTY',
}

export enum OpenMatchScheduleMode {
  ROUND_ROBIN = 'ROUND_ROBIN',
  LEAGUE_KNOCKOUT = 'LEAGUE_KNOCKOUT',
}

export class DraftSquadsDto {
  @IsInt()
  @Min(2)
  @Max(6)
  squadCount: number;

  @IsEnum(SquadDraftMode)
  mode: SquadDraftMode;

  @IsOptional()
  @IsBoolean()
  balanceGoalkeepers?: boolean = true;
}

export class MoveSquadMemberDto {
  @IsUUID()
  playerId: string;

  /** null = keluarkan pemain ke daftar unassigned */
  @IsOptional()
  @IsUUID()
  targetSquadId: string | null;
}

export class CreateQuickMatchDto {
  @IsUUID()
  homeSquadId: string;

  @IsUUID()
  awaySquadId: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  roundLabel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  kickoffTime?: string;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(90)
  matchDuration?: number;
}

export class GenerateOpenMatchScheduleDto {
  @IsEnum(OpenMatchScheduleMode)
  mode: OpenMatchScheduleMode;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  rounds?: number = 1;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(60)
  matchDurationMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  breakMinutes?: number;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  startTime?: string;

  @IsOptional()
  @IsBoolean()
  includeThirdPlace?: boolean = false;
}
