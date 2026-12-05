import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  Unique,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Player } from '../../players/entities/player.entity.js';
import { Team } from '../../teams/entities/team.entity.js';
import { TeamPlayerRole, TeamPlayerStatus } from '../../../common/enums/identity.enum.js';

@Entity('team_players')
@Unique('uq_player_team', ['playerId', 'teamId'])
@Index('idx_team_player_player_active', ['playerId', 'isActive'])
@Index('idx_team_player_team_active', ['teamId', 'isActive'])
export class TeamPlayer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'player_id', type: 'uuid' })
  playerId: string;

  @Column({ name: 'team_id', type: 'uuid' })
  teamId: string;

  @Column({ type: 'int', nullable: true })
  number: number | null;

  @Column({ type: 'enum', enum: TeamPlayerRole, default: TeamPlayerRole.PLAYER })
  role: TeamPlayerRole;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @Column({
    type: 'enum',
    enum: TeamPlayerStatus,
    default: TeamPlayerStatus.ACTIVE,
  })
  status: TeamPlayerStatus;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Player, (player) => player.teamPlayers, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'player_id' })
  player: Relation<Player>;

  @ManyToOne(() => Team, (team) => team.teamPlayers, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'team_id' })
  team: Relation<Team>;
}
