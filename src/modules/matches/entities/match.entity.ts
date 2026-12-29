import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Team } from '../../teams/entities/team.entity.js';
import { GameMode, MatchStatus } from '../../../common/enums/identity.enum.js';
import { MatchLineup } from './match-lineup.entity.js';
import { MatchEvent } from './match-event.entity.js';
import { Event } from '../../organizers/entities/event.entity.js';
import { OpenMatchSquad } from '../../open-matches/entities/open-match-squad.entity.js';
@Entity('matches')
@Index(['mode', 'status', 'createdAt'])
@Index(['homeTeamId', 'status', 'createdAt'])
@Index(['awayTeamId', 'status', 'createdAt'])
export class Match {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: GameMode, default: GameMode.SPARING })
  mode: GameMode;

  @Column({
    type: 'enum',
    enum: MatchStatus,
    default: MatchStatus.DRAFT,
  })
  status: MatchStatus;

  @Column({ name: 'match_number', type: 'int' })
  matchNumber: number;

  @Column({ name: 'round_number', type: 'int', default: 1 })
  roundNumber: number;

  @Column({ name: 'round_label', type: 'varchar', length: 60 })
  roundLabel: string; // Contoh: "MATCHDAY 1", "PEREMPAT FINAL", "SEMIFINAL", "FINAL"

  @Column({ name: 'kickoff_time', type: 'varchar', length: 20 })
  kickoffTime: string; // Contoh: "19:00"

  @Column({ name: 'home_team_id', type: 'uuid', nullable: true })
  homeTeamId: string | null;

  @Column({ name: 'away_team_id', type: 'uuid', nullable: true })
  awayTeamId: string | null;

  @Index()
  @Column({ type: 'varchar', length: 6, nullable: true })
  matchPin: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true, unique: true })
  refereeToken: string | null;

  @Column({ type: 'int', default: 15 })
  matchDuration: number;

  @Column({ type: 'int', default: 5 })
  bufferDuration: number;

  @Column({ type: 'varchar', length: 10, default: '19:00' })
  startTime: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  venueName: string | null;

  @Column({ name: 'pitch_name', type: 'varchar', length: 60, default: 'Lapangan 1' })
  pitchName: string;

  @Column({ name: 'home_placeholder', type: 'varchar', length: 80, nullable: true })
  homePlaceholder: string | null;

  @Column({ name: 'away_placeholder', type: 'varchar', length: 80, nullable: true })
  awayPlaceholder: string | null;

  @Column({ type: 'int', nullable: true })
  homePenaltyScore: number | null;

  @Column({ type: 'int', nullable: true })
  awayPenaltyScore: number | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  refereeName: string | null;

  @Column({ name: 'home_score', type: 'int', default: 0 })
  homeScore: number | null;

  @Column({ name: 'away_score', type: 'int', default: 0 })
  awayScore: number | null;

  @Column({ name: 'group_name', type: 'varchar', length: 16, nullable: true })
  groupName: string | null; // Contoh: "A", "B", "C", "D" (null jika single league / knockout)

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  eventId: string | null;

  @Column({ type: 'boolean', default: false })
  isVerifiedStats: boolean;

  @Column({ type: 'varchar', length: 20, default: 'NOT_STARTED' })
  currentPeriod: 'NOT_STARTED' | '1H' | 'HT' | '2H' | 'FT';

  @Column({ type: 'timestamptz', nullable: true })
  periodStartedAt: Date | null;

  @Column({ type: 'int', default: 0 })
  elapsedSecondsBeforePause: number;

  @Column({ name: 'home_squad_id', type: 'uuid', nullable: true })
  homeSquadId: string | null;

  @Column({ name: 'away_squad_id', type: 'uuid', nullable: true })
  awaySquadId: string | null;

  // Relations:
  @ManyToOne(() => OpenMatchSquad, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'home_squad_id' })
  homeSquad: Relation<OpenMatchSquad> | null;

  @ManyToOne(() => OpenMatchSquad, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'away_squad_id' })
  awaySquad: Relation<OpenMatchSquad> | null;

  @ManyToOne(() => Team, (team) => team.homeMatches, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'home_team_id' })
  homeTeam: Relation<Team>;

  @ManyToOne(() => Team, (team) => team.awayMatches, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'away_team_id' })
  awayTeam: Relation<Team>;

  @OneToMany(() => MatchLineup, (lineup) => lineup.match)
  lineups: MatchLineup[];

  @OneToMany(() => MatchEvent, (event) => event.match)
  events: MatchEvent[];

  @ManyToOne(() => Event, (event) => event.matches, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'eventId' })
  event: Relation<Event>;
}
