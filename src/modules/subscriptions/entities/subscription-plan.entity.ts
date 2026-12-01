import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { PlanType } from '../../../common/enums/subscription.enum.js';

@Entity('subscription_plans')
export class SubscriptionPlan extends BaseEntity {
  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @Column({ type: 'enum', enum: PlanType, default: PlanType.PAY_PER_EVENT })
  type: PlanType;

  @Column({ type: 'int' })
  price: number;

  @Column({ type: 'int', default: 1, name: 'duration_days' })
  durationDays: number;

  @Column({ type: 'int', default: 2, name: 'max_premium_quota' })
  maxPremiumQuota: number;

  @Column({ type: 'jsonb', nullable: true })
  features: string[] | null;

  @Column({ type: 'boolean', default: true, name: 'is_active' })
  isActive: boolean;
}