import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';
import { Customer } from '../customers/entities/customer.entity.js';
import { Team } from '../teams/entities/team.entity.js';
import { Event } from '../organizers/entities/event.entity.js';
import { Organizer } from '../organizers/entities/organizer.entity.js';
import { AuthModule } from '../auth/auth.module.js';
// Import entity lain yang dibutuhkan

@Module({
  imports: [TypeOrmModule.forFeature([Customer, Team, Event, Organizer]), AuthModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}