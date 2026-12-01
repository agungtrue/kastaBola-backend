import { Entity, Column, ManyToOne, OneToMany, JoinColumn, Index, Relation } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import {
  CustomerRole,
  Gender,
  PlayerPosition,
  DominantFoot,
} from '../../../common/enums/identity.enum.js';
import { Team } from '../../teams/entities/team.entity.js';
import { Player } from '../../players/entities/player.entity.js';
import { SubscriptionInvoice } from '../../subscriptions/entities/subscription-invoice.entity.js';
import { Subscription } from '../../subscriptions/entities/subscription.entity.js';

export type AuthProvider = 'LOCAL' | 'GOOGLE';

@Entity('customers')
@Index(['teamId', 'isActive', 'email'])
@Index(['teamId', 'isActive', 'phone'])
@Index('idx_customer_mmr_desc', ['mmr'])
@Index('idx_customer_google_id', ['googleId'])
export class Customer extends BaseEntity {
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 20, unique: true, nullable: true })
  phone: string | null;

  @Column({ name: 'password_hash', type: 'varchar', length: 255, nullable: true })
  passwordHash: string | null;

  @Column({ name: 'full_name', type: 'varchar', length: 100 })
  fullName: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  nickname: string | null;

  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl: string | null;

  @Column({
    name: 'role',
    type: 'enum',
    enum: CustomerRole,
    default: CustomerRole.PLAYER,
  })
  role: CustomerRole;

  @Column({
    name: 'auth_provider',
    type: 'varchar',
    length: 20,
    default: 'LOCAL',
  })
  authProvider: AuthProvider;

  @Column({ type: 'uuid', nullable: true })
  teamId: string | null;

  @Column({
    type: 'enum',
    enum: Gender,
    default: Gender.MALE,
  })
  gender: Gender;

  @Column({ name: 'birth_date', type: 'date', nullable: true })
  birthDate: Date | null;

  @Column({
    name: 'preferred_position',
    type: 'enum',
    enum: PlayerPosition,
    nullable: true,
  })
  preferredPosition: PlayerPosition | null;

  @Column({
    name: 'dominant_foot',
    type: 'enum',
    enum: DominantFoot,
    nullable: true,
  })
  dominantFoot: DominantFoot | null;

  @Column({ name: 'region_id', type: 'bigint', nullable: true })
  regionId: number | null;

  @Column({ name: 'is_verified', type: 'boolean', default: false })
  isVerified: boolean;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'google_id', type: 'varchar', length: 255, nullable: true })
  @Index()
  googleId: string | null;

  @Column({ type: 'int', default: 1000 })
  mmr: number;

  @Column({ type: 'timestamp', nullable: true })
  lastLoginAt: Date;

  @ManyToOne(() => Team, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'teamId' })
  team: Relation<Team> | null;

  @OneToMany(() => Player, (player) => player.customer)
  players: Relation<Player>[];

  @Column({ type: 'jsonb', nullable: true, name: 'favorite_clubs' })
  favoriteClubs: { clubId: string; isMain: boolean }[];

  @OneToMany(() => SubscriptionInvoice, (inv) => inv.createdBy)
  SubscriptionInvoice: Relation<SubscriptionInvoice>[];

  @OneToMany(() => Subscription, (subs) => subs.createdBy)
  Subscription: Relation<Subscription>[];
}