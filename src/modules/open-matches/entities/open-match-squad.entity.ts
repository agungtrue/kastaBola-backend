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
import { Event } from '../../organizers/entities/event.entity.js';
import { OpenMatchSquadMember } from './open-match-squad-member.entity.js';

@Entity('open_match_squads')
@Index(['eventId', 'sortOrder'])
export class OpenMatchSquad {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'event_id', type: 'uuid' })
  eventId: string;

  @Column({ type: 'varchar', length: 60 })
  name: string; // Contoh: "Tim Merah", "Tim Kuning", "Tim A"

  @Column({ type: 'varchar', length: 20, nullable: true })
  color: string | null; // Contoh: "#EF4444" atau token warna UI

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => Event, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'event_id' })
  event: Relation<Event>;

  @OneToMany(() => OpenMatchSquadMember, (member) => member.squad)
  members: Relation<OpenMatchSquadMember>[];
}