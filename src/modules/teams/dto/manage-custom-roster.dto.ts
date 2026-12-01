import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class AddCustomTeamRosterDto {
  @IsUUID('4', { message: 'playerId harus berupa UUID yang valid.' })
  playerId: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  jerseyNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  position?: string;
}