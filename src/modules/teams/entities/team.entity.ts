import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { TeamPlayer } from '../../players/entities/team_players.entity.js';
import { Match } from '../../matches/entities/match.entity.js';
import { Customer } from '../../customers/entities/customer.entity.js';

export enum TeamType {
  OFFICIAL = 'OFFICIAL',
  CUSTOM_TEMP = 'CUSTOM_TEMP',
}

@Entity('teams')
@Index(['eloRating'])
export class Team {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  createdById: string | null;

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  ownerId: string | null;

  @Index()
  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 10, nullable: true })
  shortCode: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  logoUrl: string | null;

  @Column({ name: 'banner_url', type: 'varchar', length: 255, nullable: true })
  bannerUrl: string | null;

  @Index()
  @Column({ name: 'region_id', type: 'bigint', nullable: true })
  regionId: number | null;

  @Column({ name: 'open_sparring', type: 'boolean', default: true })
  openSparring: boolean;

  @Column({ name: 'open_recruitment', type: 'boolean', default: false })
  openRecruitment: boolean;

  @Column({ name: 'is_verified', type: 'boolean', default: false })
  isVerified: boolean;

  @Column({
    name: 'team_type',
    type: 'enum',
    enum: TeamType,
    default: TeamType.OFFICIAL,
  })
  teamType: TeamType;

  @Column({ type: 'varchar', length: 255, nullable: true })
  homeground: string | null;

  @Column({ type: 'int', default: 1600 })
  eloRating: number;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 120, unique: true })
  publicSlug: string;

  @Column({ type: 'varchar', length: 10, nullable: true })
  establishedYear: string;

  @Column({ name: 'captain_name', type: 'varchar', length: 100, nullable: true })
  captainName: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  captainPhone: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Customer, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'createdById' })
  createdBy: Relation<Customer>;

  @ManyToOne(() => Customer, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'ownerId' })
  owner: Relation<Customer>;

  // Relasi ke Pivot Roster (Maksimal 3 Tim Aktif per Pemain)
  @OneToMany(() => TeamPlayer, (teamPlayer) => teamPlayer.team)
  teamPlayers: Relation<TeamPlayer>[];

  @OneToMany(() => Match, (match) => match.homeTeam)
  homeMatches: Relation<Match>[];

  @OneToMany(() => Match, (match) => match.awayTeam)
  awayMatches: Relation<Match>[];
}
