import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { VenuesService, CreateVenueDto } from './venues.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

@Controller('venues')
export class VenuesController {
  constructor(private readonly venuesService: VenuesService) {}

  @Get()
  async findAll() {
    return await this.venuesService.findAll();
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  async create(@Body() dto: CreateVenueDto) {
    return await this.venuesService.create(dto);
  }
}