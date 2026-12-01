import { Entity, PrimaryGeneratedColumn, Column, Index, CreateDateColumn } from 'typeorm';

@Entity('venues')
@Index('idx_venue_matches_count', ['totalMatchesCreated'])
export class Venue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 150 })
  name: string;

  @Column({ type: 'text' })
  address: string;

  @Column({ length: 100, default: 'Jakarta' })
  city: string;

  @Column({ name: 'total_matches_created', type: 'int', default: 0 })
  totalMatchesCreated: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
