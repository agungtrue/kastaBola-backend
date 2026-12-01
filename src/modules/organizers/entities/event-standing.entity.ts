import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
  Index,
} from 'typeorm';
import { Event } from './event.entity.js';
import { Team } from '../../teams/entities/team.entity.js';

@Entity('event_standings')
@Unique(['eventId', 'teamId'])
@Index(['eventId', 'rank'])
export class EventStanding {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'event_id', type: 'uuid' })
  eventId: string;

  @ManyToOne(() => Event, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'event_id' })
  event: Event;

  @Column({ name: 'team_id', type: 'uuid' })
  teamId: string;

  @ManyToOne(() => Team, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'team_id' })
  team: Team;

  @Column({ name: 'group_name', type: 'varchar', length: 50, nullable: true })
  groupName: string | null;

  @Column({ type: 'int', default: 0 })
  played: number; // MP (Main)

  @Column({ type: 'int', default: 0 })
  won: number; // W (Menang)

  @Column({ type: 'int', default: 0 })
  drawn: number; // D (Seri)

  @Column({ type: 'int', default: 0 })
  lost: number; // L (Kalah)

  @Column({ name: 'goals_for', type: 'int', default: 0 })
  goalsFor: number; // GF (Gol Masuk)

  @Column({ name: 'goals_against', type: 'int', default: 0 })
  goalsAgainst: number; // GA (Gol Kebobolan)

  @Column({ name: 'goal_difference', type: 'int', default: 0 })
  goalDifference: number; // GD (Selisih Gol)

  @Column({ type: 'int', default: 0 })
  points: number; // PTS (Poin)

  @Column({ type: 'int', default: 1 })
  rank: number;

  @Column({ name: 'is_qualified', type: 'boolean', default: false })
  isQualified: boolean; // Penanda zona lolos (Top 4 Semifinal / Juara Liga)

  @Column({ name: 'seed_order', type: 'int', default: 0 })
  seedOrder: number; // Urutan undian awal sebagai tie-breaker terakhir

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}