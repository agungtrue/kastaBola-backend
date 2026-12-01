import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import type { Relation } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { Customer } from '../../customers/entities/customer.entity.js';
import { Organizer } from '../../organizers/entities/organizer.entity.js';
import { SubscriptionPlan } from './subscription-plan.entity.js';
import { SubsStatus } from '../../../common/enums/subscription.enum.js';

@Entity('subscriptions')
@Index(['organizerId', 'status'])
@Index(['createdById', 'status'])
export class Subscription extends BaseEntity {
  @Column({ type: 'uuid', name: 'created_by_id' })
  createdById: string;

  @Column({ type: 'uuid', nullable: true, name: 'organizer_id' })
  organizerId: string | null;

  @Column({ type: 'uuid', name: 'plan_id' })
  planId: string;

  @Column({ type: 'enum', enum: SubsStatus, default: SubsStatus.ACTIVE })
  status: SubsStatus;

  @Column({ type: 'int', default: 0, name: 'used_premium_quota' })
  usedPremiumQuota: number;

  @Column({ type: 'int', default: 0, name: 'remaining_premium_quota' })
  remainingPremiumQuota: number;

  @Column({ type: 'timestamptz', name: 'start_date' })
  startDate: Date;

  @Column({ type: 'timestamptz', name: 'end_date' })
  endDate: Date;

  // Relations
  @ManyToOne(() => Customer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: Relation<Customer>;

  @ManyToOne(() => Organizer, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'organizer_id' })
  organizer: Relation<Organizer> | null;

  @ManyToOne(() => SubscriptionPlan)
  @JoinColumn({ name: 'plan_id' })
  plan: Relation<SubscriptionPlan>;
}