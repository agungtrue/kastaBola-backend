import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';

// Entities (Domain Organizers & Events)
import { Organizer } from './entities/organizer.entity.js';
import { Event } from './entities/event.entity.js';
import { EventRegistration } from './entities/event-registration.entity.js';

// Entities
import { Customer } from '../customers/entities/customer.entity.js';
import { Team } from '../teams/entities/team.entity.js';
import { TeamPlayer } from '../players/entities/team_players.entity.js';
import { Player } from '../players/entities/player.entity.js';
import { EventStanding } from './entities/event-standing.entity.js';
import { MatchEvent } from '../matches/entities/match-event.entity.js';
import { MatchLineup } from '../matches/entities/match-lineup.entity.js';

// Controllers
import { OrganizersController } from './organizers.controller.js';
import { EventsController } from './events.controller.js';
import { StandingsController } from './standings.controller.js';
import { MatchEngineController } from './match-engine.controller.js';

// Services
import { OrganizersService } from './organizers.service.js';
import { EventRegistrationsService } from './event-registrations.service.js';
import { TeamsService } from '../teams/teams.service.js';
import { MatchEngineService } from './match-engine.service.js';
import { EventStatisticsService } from './event-statistics.service.js';

// Guards
import { EventOwnerGuard } from './guards/event-owner.guard.js';
import { TeamRepresentativeGuard } from '../teams/guards/team-representative.guard.js';
import { EventScheduleService } from './event-schedule.service.js';
import { Match } from '../matches/entities/match.entity.js';
import { StandingsService } from './standings.service.js';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Organizer,
      Event,
      EventRegistration,
      Customer,
      Team,
      TeamPlayer,
      Player,
      Match,
      MatchLineup,
      MatchEvent,
      EventStanding,
    ]),
    AuthModule,
    SubscriptionsModule,
    NotificationsModule,
  ],
  controllers: [OrganizersController, EventsController, StandingsController, MatchEngineController],
  providers: [
    OrganizersService,
    EventRegistrationsService,
    EventScheduleService,
    StandingsService,
    TeamsService,
    MatchEngineService,
    EventStatisticsService,
    EventOwnerGuard,
    TeamRepresentativeGuard,
  ],
  exports: [OrganizersService, EventRegistrationsService, EventScheduleService, StandingsService, TeamsService, EventOwnerGuard, TypeOrmModule],
})
export class OrganizersModule {}
