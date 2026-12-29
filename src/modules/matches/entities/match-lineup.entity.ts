import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
  Index,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Match } from './match.entity.js';
import { Team } from '../../teams/entities/team.entity.js';
import { Player } from '../../players/entities/player.entity.js';
import { PlayerPosition } from '../../../common/enums/identity.enum.js';
import { OpenMatchSquad } from '../../open-matches/entities/open-match-squad.entity.js';

@Entity('match_lineups')
@Unique(['matchId', 'playerId'])
@Index(['matchId', 'teamId'])
@Index(['playerId'])
@Index(['matchId', 'squadId'])
export class MatchLineup {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  matchId: string;

  @Column({ type: 'uuid', nullable: true })
  teamId: string | null;

  @Column({ name: 'squad_id', type: 'uuid', nullable: true })
  squadId: string | null;

  @Column({ type: 'uuid' })
  playerId: string;

  @Column({ type: 'enum', enum: PlayerPosition })
  position: PlayerPosition;

  @Column({ type: 'boolean', default: false })
  isCaptain: boolean;

  @Column({ type: 'int', nullable: true })
  jerseyNumber: number | null;

  @CreateDateColumn()
  createdAt: Date;

  // Relations
  @ManyToOne(() => Match, (match) => match.lineups, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'matchId' })
  match: Relation<Match>;

  @ManyToOne(() => Team, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'teamId' })
  team: Relation<Team> | null;

  @ManyToOne(() => OpenMatchSquad, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'squad_id' })
  squad: Relation<OpenMatchSquad> | null;

  @ManyToOne(() => Player, (player) => player.lineups, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'playerId' })
  player: Relation<Player>;
}
