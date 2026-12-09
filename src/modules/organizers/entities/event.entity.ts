import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Customer } from '../../customers/entities/customer.entity.js';
import { Organizer } from './organizer.entity.js';
import {
  EventType,
  EventStatus,
  SportType,
  ScheduleStatus,
} from '../../../common/enums/identity.enum.js';
import { Match } from '../../matches/entities/match.entity.js';
import { EventRegistration } from './event-registration.entity.js';

@Entity('events')
@Index(['createdById', 'status'])
@Index(['organizerId', 'status'])
@Index(['eventDate', 'status'])
export class Event {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  organizerId: string | null;

  @Column({ type: 'varchar', length: 150 })
  title: string;

  @Column({ type: 'varchar', length: 180, unique: true })
  @Index()
  slug: string;

  @Column({
    name: 'schedule_status',
    type: 'enum',
    enum: ScheduleStatus,
    default: ScheduleStatus.NONE,
  })
  scheduleStatus: ScheduleStatus;

  @Column({ name: 'banner_url', type: 'varchar', length: 255, nullable: true })
  bannerUrl: string | null;

  @Index()
  @Column({ name: 'region_id', type: 'bigint', nullable: true })
  regionId: number | null;

  @Column({ type: 'enum', enum: EventType, default: EventType.OPEN_MATCH })
  eventType: EventType;

  @Column({ type: 'enum', enum: SportType, default: SportType.MINI_SOCCER })
  sportType: SportType;

  @Column({ type: 'enum', enum: EventStatus, default: EventStatus.PUBLISHED })
  status: EventStatus;

  @Column({ type: 'varchar', length: 150 })
  venueName: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  pitchName: string | null;

  @Column({ name: 'pitch_count', type: 'int', default: 1 })
  pitchCount: number;

  @Column({ name: 'default_match_duration', type: 'int', default: 20 })
  defaultMatchDuration: number;

  @Column({ name: 'default_break_minutes', type: 'int', default: 5 })
  defaultBreakMinutes: number;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  @Column({ type: 'timestamp' })
  eventDate: Date;

  @Column({
    name: 'is_registration_locked',
    type: 'boolean',
    default: false,
  })
  isRegistrationLocked: boolean;

  @Column({ type: 'int', default: 120 })
  durationMinutes: number;

  @Column({ type: 'varchar', length: 20, default: '7v7' })
  gameFormat: string;

  @Column({ type: 'boolean', default: true })
  includeReferee: boolean;

  @Column({ type: 'boolean', default: true })
  includePhotographer: boolean;

  @Column({ type: 'boolean', default: true })
  includeWater: boolean;

  @Column({ type: 'boolean', default: true })
  includeBibs: boolean;

  @Column({ type: 'boolean', default: false, name: 'is_premium_unlocked' })
  isPremiumUnlocked: boolean;

  @Column({ type: 'boolean', default: false, name: 'include_first_aid' })
  includeFirstAid: boolean;

  @Column({ type: 'boolean', default: false, name: 'include_laundry' })
  includeLaundry: boolean;

  @Column({ type: 'jsonb', nullable: true, name: 'additional_facilities' })
  additionalFacilities: string[] | null;

  @Column({ type: 'jsonb', nullable: true, name: 'match_rules' })
  matchRules: string[] | null;

  @Column({ type: 'int', default: 0 })
  pricePerSlot: number;

  @Column({ type: 'int', default: 0 })
  pricePerTeam: number;

  @Column({ type: 'int', default: 14 })
  maxSlots: number;

  @Column({ type: 'int', default: 0 })
  filledSlots: number;

  @Column({ type: 'int', default: 0 })
  pitchCost: number;

  @Column({ type: 'int', default: 0 })
  refereeFee: number;

  @Column({ type: 'int', default: 0 })
  photographerFee: number;

  @Column({ type: 'int', default: 0 })
  otherCosts: number;

  @Column({ name: 'maps_url', type: 'text', nullable: true })
  mapsUrl?: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  latitude?: number | null;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  longitude?: number | null;

  @Column({
    name: 'show_participants',
    type: 'boolean',
    default: false,
  })
  showParticipants: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relations
  @ManyToOne(() => Organizer, (organizer) => organizer.events, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'organizerId' })
  organizer: Relation<Organizer> | null;

  @ManyToOne(() => Customer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'createdById' })
  createdBy: Relation<Customer>;

  @OneToMany(() => Match, (match) => match.event)
  matches: Relation<Match>[];

  @OneToMany(() => EventRegistration, (registration) => registration.event)
  registrations: Relation<EventRegistration>[];
}
