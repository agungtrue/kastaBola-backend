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
import { Customer } from '../../customers/entities/customer.entity.js';
import { PlayerPosition, DominantFoot } from '../../../common/enums/identity.enum.js';
import { Team } from '../../teams/entities/team.entity.js';
import { TeamPlayer } from '../../players/entities/team_players.entity.js';
import { MatchLineup } from '../../matches/entities/match-lineup.entity.js';

@Entity('players')
@Index(['customerId'], { unique: true, where: '"customerId" IS NOT NULL' })
@Index(['nickname'], { unique: true, where: '"nickname" IS NOT NULL' })
export class Player {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Nullable agar kapten tim bisa buat "Ghost/Dummy Player" sebelum pemain daftar akun
  @Column({ type: 'uuid', nullable: true })
  customerId: string | null;

  @Column({ type: 'uuid', nullable: true })
  primaryTeamId: string | null;

  @ManyToOne(() => Team, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'primaryTeamId' })
  primaryTeam: Relation<Team> | null;

  @Column({ type: 'varchar', length: 120 })
  fullName: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  nickname: string;

  @Column({ type: 'enum', enum: PlayerPosition, default: PlayerPosition.MF })
  position: PlayerPosition;

  @Column({ type: 'enum', enum: DominantFoot, default: DominantFoot.RIGHT })
  dominantFoot: DominantFoot;

  @Column({ type: 'varchar', length: 255, nullable: true })
  avatarUrl: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  bannerUrl: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city: string | null;

  @Column({ type: 'text', nullable: true })
  bio: string | null;

  @Column({ type: 'jsonb', nullable: true })
  socialMedia: {
    instagram?: string | null;
    tiktok?: string | null;
  } | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relasi ke User / Account KastaBola
  @ManyToOne(() => Customer, (customer) => customer.players, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'customerId' })
  customer: Relation<Customer>;

  // Relasi ke Tim-Tim yang Diikuti (Maksimal 3 Tim Aktif via team_players)
  @OneToMany(() => TeamPlayer, (teamPlayer) => teamPlayer.player)
  teamPlayers: Relation<TeamPlayer>[];

  @OneToMany(() => MatchLineup, (lineup) => lineup.player)
  lineups: MatchLineup[];
}