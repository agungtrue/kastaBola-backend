import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OpenMatchSquad } from './entities/open-match-squad.entity.js';
import { OpenMatchSquadMember } from './entities/open-match-squad-member.entity.js';
import { EventRegistration } from '../organizers/entities/event-registration.entity.js';
import { OpenMatchesController } from './open-matches.controller.js';
import { OpenMatchesService } from './open-matches.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { Match } from '../matches/entities/match.entity.js';
import { MatchLineup } from '../matches/entities/match-lineup.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      OpenMatchSquad,
      OpenMatchSquadMember,
      EventRegistration,
      Match,
      MatchLineup,
    ]),
    AuthModule,
  ],
  controllers: [OpenMatchesController],
  providers: [OpenMatchesService],
  exports: [OpenMatchesService],
})
export class OpenMatchesModule {}