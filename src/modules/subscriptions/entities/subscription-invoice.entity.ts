import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import type { Relation } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity.js';
import { Customer } from '../../customers/entities/customer.entity.js';
import { Organizer } from '../../organizers/entities/organizer.entity.js';
import { Event } from '../../organizers/entities/event.entity.js';
import { SubscriptionPlan } from './subscription-plan.entity.js';
import { InvoiceStatus } from '../../../common/enums/subscription.enum.js';

@Entity('subscription_invoices')
@Index(['invoiceNumber'], { unique: true })
@Index(['createdById', 'status'])
@Index(['organizerId', 'status'])
export class SubscriptionInvoice extends BaseEntity {
  @Column({ type: 'varchar', length: 100, unique: true, name: 'invoice_number' })
  invoiceNumber: string;

  @Column({ type: 'uuid', name: 'created_by_id' })
  createdById: string;

  @Column({ type: 'uuid', nullable: true, name: 'organizer_id' })
  organizerId: string | null;

  @Column({ type: 'uuid', name: 'plan_id' })
  planId: string;

  @Column({ type: 'uuid', nullable: true, name: 'event_id' })
  eventId: string | null;

  @Column({ type: 'int' })
  amount: number;

  @Column({ type: 'enum', enum: InvoiceStatus, default: InvoiceStatus.PENDING })
  status: InvoiceStatus;

  @Column({ type: 'boolean', default: false, name: 'is_trial' })
  isTrial: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true, name: 'payment_gateway_tx_id' })
  paymentGatewayTxId: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'payment_url' })
  paymentUrl: string | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'paid_at' })
  paidAt: Date | null;

  @Column({ type: 'timestamptz', name: 'expired_at' })
  expiredAt: Date;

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

  @ManyToOne(() => Event, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'event_id' })
  event: Relation<Event> | null;
}
