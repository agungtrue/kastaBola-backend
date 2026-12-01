import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OpenMatch } from './entities/open-match.entity.js';
import { OpenMatchesService } from './open-matches.service.js';
import { OpenMatchesController } from './open-matches.controller.js';
import { VenuesModule } from '../venues/venues.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([OpenMatch]),
    VenuesModule,
  ],
  controllers: [OpenMatchesController],
  providers: [OpenMatchesService],
  exports: [OpenMatchesService],
})
export class OpenMatchesModule {}