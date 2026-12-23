import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TeamsController } from './teams.controller.js';

import { TeamsService } from './teams.service.js';
import { PlayersService } from '../players/players.service.js';

import { Team } from './entities/team.entity.js';
import { Player } from '../players/entities/player.entity.js';
import { Match } from '../matches/entities/match.entity.js';
import { MatchLineup } from '../matches/entities/match-lineup.entity.js';
import { MatchEvent } from '../matches/entities/match-event.entity.js';
import { Customer } from '../customers/entities/customer.entity.js';
import { TeamPlayer } from '../players/entities/team_players.entity.js';
import { AuthModule } from '../auth/auth.module.js';
import { EventRegistration } from '../organizers/entities/event-registration.entity.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Team, Player, TeamPlayer, Match, MatchLineup, MatchEvent, Customer, EventRegistration]),
    AuthModule,
    NotificationsModule,
  ],
  controllers: [TeamsController],
  providers: [TeamsService, PlayersService],
  exports: [TeamsService],
})
export class TeamsModule {}
