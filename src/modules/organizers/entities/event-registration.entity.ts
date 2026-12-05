import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Event } from './event.entity.js';
import { Customer } from '../../customers/entities/customer.entity.js';
import { Player } from '../../players/entities/player.entity.js';
import { Team } from '../../teams/entities/team.entity.js';

export enum RegistrationStatus {
  PENDING = 'PENDING',           // Sudah daftar / terima undangan, menunggu verifikasi pembayaran EO
  INVITED_TEAM = 'INVITED_TEAM', // Diundang manual oleh EO, menunggu ACC Captain/Owner tim
  CONFIRMED = 'CONFIRMED',       // Slot terkunci resmi
  REJECTED = 'REJECTED',         // Ditolak EO atau ditolak Captain tim
  CANCELLED = 'CANCELLED',       // Dibatalkan
}

@Entity('event_registrations')
@Index(['eventId', 'status'])
@Index(['teamId', 'eventId'])
@Index(['playerId', 'eventId'])
export class EventRegistration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'event_id', type: 'uuid' })
  eventId: string;

  // Akun Customer yang melakukan klik "Apply / Daftar" (Player individu atau Captain/Manager tim)
  @Column({ name: 'registered_by_id', type: 'uuid' })
  registeredById: string;

  // Terisi jika eventType === OPEN_MATCH (pendaftaran perorangan)
  @Column({ name: 'player_id', type: 'uuid', nullable: true })
  playerId: string | null;

  // Terisi jika eventType === FEO_MATCH / MINI_LEAGUE (pendaftaran per tim)
  @Column({ name: 'team_id', type: 'uuid', nullable: true })
  teamId: string | null;

  @Column({
    type: 'enum',
    enum: RegistrationStatus,
    default: RegistrationStatus.PENDING,
  })
  status: RegistrationStatus;

  @Column({ name: 'amount_due', type: 'int', default: 0 })
  amountDue: number;

  @Column({ name: 'payment_proof_url', type: 'varchar', length: 255, nullable: true })
  paymentProofUrl: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relations
  @ManyToOne(() => Event, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'event_id' })
  event: Relation<Event>;

  @ManyToOne(() => Customer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'registered_by_id' })
  registeredBy: Relation<Customer>;

  @ManyToOne(() => Player, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'player_id' })
  player: Relation<Player> | null;

  @ManyToOne(() => Team, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'team_id' })
  team: Relation<Team> | null;
}