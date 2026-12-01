import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { Venue } from '../../venues/entities/venue.entity.js'

export enum OpenMatchStatus {
  OPEN = 'OPEN',
  FULL = 'FULL',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

@Entity('open_matches')
@Index('idx_open_matches_status_date', ['status', 'matchDate'])
@Index('idx_open_matches_venue', ['venueId'])
export class OpenMatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'host_player_id' })
  hostPlayerId: string;

  @Column({ name: 'venue_id' })
  venueId: string;

  @ManyToOne(() => Venue, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'venue_id' })
  venue: Venue;

  @Column({ name: 'match_date', type: 'timestamp' })
  matchDate: Date;

  @Column({ name: 'total_slots', type: 'int' })
  totalSlots: number;

  @Column({ name: 'filled_slots', type: 'int', default: 1 })
  filledSlots: number;

  @Column({ name: 'price_per_slot', type: 'decimal', precision: 10, scale: 2, default: 0 })
  pricePerSlot: number;

  @Column({ type: 'enum', enum: OpenMatchStatus, default: OpenMatchStatus.OPEN })
  status: OpenMatchStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}