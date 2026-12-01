import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Request,
  Patch,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { OrganizersService } from './organizers.service.js';
import { CreateOrganizerDto } from './dto/create-organizer.dto.js';
import { CreateEventDto } from './dto/create-event.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { UpdateEventFinancialsDto } from './dto/update-event-financials.dto.js';
import { UpdateOrganizerDto } from './dto/update-organizer.dto.js';
import { ActivePassGuard } from '../subscriptions/guards/active-pass.guard.js';

@Controller('organizers')
export class OrganizersController {
  constructor(private readonly organizersService: OrganizersService) {}

  @Get('my-organizers')
  @UseGuards(JwtAuthGuard)
  async getMyOrganizers(@Request() req: any) {
    return this.organizersService.getMyOrganizers(req.user.id);
  }

  @Get('events/public')
  async getPublicEvents() {
    return this.organizersService.getPublicEvents();
  }

  @Patch('events/:eventId/financials')
  @UseGuards(JwtAuthGuard)
  updateEventFinancials(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Request() req: any,
    @Body() dto: UpdateEventFinancialsDto,
  ) {
    return this.organizersService.updateEventFinancials(eventId, req.user.id, dto);
  }

  @Get('slug/:slug')
  async getOrganizerBySlug(@Param('slug') slug: string) {
    return this.organizersService.findBySlug(slug);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  async createOrganizer(@Request() req: any, @Body() dto: CreateOrganizerDto) {
    return this.organizersService.createOrganizer(req.user.id, dto);
  }

  @Post(':organizerId/events')
  @UseGuards(JwtAuthGuard)
  async createEvent(
    @Param('organizerId') organizerId: string,
    @Request() req: any,
    @Body() dto: CreateEventDto,
  ) {
    return this.organizersService.createEvent(organizerId, req.user.id, dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  async updateOrganizer(
    @Param('id') id: string,
    @Request() req: any,
    @Body() dto: UpdateOrganizerDto,
  ) {
    return this.organizersService.updateOrganizer(id, req.user.id, dto);
  }

  @Get('public')
  async getPublicOrganizers(
    @Query('search') search?: string,
    @Query('region') region?: string,
    @Query('category') category?: string,
    @Query('sortBy') sortBy?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.organizersService.getPublicOrganizers({
      search,
      region,
      category,
      sortBy,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 12,
    });
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async getOrganizerById(@Param('id') id: string, @Request() req: any) {
    return this.organizersService.findById(id, req.user.id);
  }
}
