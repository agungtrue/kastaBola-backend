import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
  Index,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Event } from '../../organizers/entities/event.entity.js';
import { OpenMatchSquad } from './open-match-squad.entity.js';
import { EventRegistration } from '../../organizers/entities/event-registration.entity.js';
import { Player } from '../../players/entities/player.entity.js';
import { PlayerPosition } from '../../../common/enums/identity.enum.js';

@Entity('open_match_squad_members')
@Unique(['eventId', 'playerId'])
@Index(['squadId'])
@Index(['eventId', 'squadId'])
export class OpenMatchSquadMember {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'event_id', type: 'uuid' })
  eventId: string;

  @Column({ name: 'squad_id', type: 'uuid' })
  squadId: string;

  @Column({ name: 'registration_id', type: 'uuid' })
  registrationId: string;

  @Column({ name: 'player_id', type: 'uuid' })
  playerId: string;

  @Column({ type: 'enum', enum: PlayerPosition, nullable: true })
  position: PlayerPosition | null;

  @Column({ name: 'is_captain', type: 'boolean', default: false })
  isCaptain: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  // Relations
  @ManyToOne(() => Event, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'event_id' })
  event: Relation<Event>;

  @ManyToOne(() => OpenMatchSquad, (squad) => squad.members, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'squad_id' })
  squad: Relation<OpenMatchSquad>;

  @ManyToOne(() => EventRegistration, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'registration_id' })
  registration: Relation<EventRegistration>;

  @ManyToOne(() => Player, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'player_id' })
  player: Relation<Player>;
}