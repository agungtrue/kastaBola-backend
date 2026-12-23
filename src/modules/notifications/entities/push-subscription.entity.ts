import {
  Entity,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  Relation,
} from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { Customer } from '../../customers/entities/customer.entity.js'; // sesuaikan path

@Entity('push_subscriptions')
@Index(['customerId', 'isActive'])
export class PushSubscription extends BaseEntity {
  @Index()
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer: Relation<Customer> | null;

  // Endpoint dari browser unik per device/browser
  @Column({ type: 'text', unique: true })
  endpoint: string;

  @Column({ name: 'p256dh', type: 'text' })
  p256dh: string;

  @Column({ name: 'auth', type: 'text' })
  auth: string;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}