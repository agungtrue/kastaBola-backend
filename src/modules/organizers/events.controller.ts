import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
  Query,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { EventOwnerGuard } from './guards/event-owner.guard.js';
import { EventRegistrationsService } from './event-registrations.service.js';
import { EventScheduleService } from './event-schedule.service.js';
import {
  ApplyEventDto,
  UpdateEventDto,
  UpdateRegistrationStatusDto,
} from './dto/event-management.dto.js';
import { ManualAddParticipantDto } from './dto/manual-add-participant.dto.js';
import { GenerateScheduleDto } from './dto/generate-schedule.dto.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import { ActivePassGuard } from '../subscriptions/guards/active-pass.guard.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { UpdateEventInfoDto } from './dto/update-event-info.dto.js';
import { CreateSparingDto } from './dto/create-sparing.dto.js';
import { ToggleRegistrationLockDto } from './dto/update-registration-lock.dto.js';

@Controller('events')
export class EventsController {
  constructor(
    private readonly eventRegistrationsService: EventRegistrationsService,
    private readonly eventScheduleService: EventScheduleService,
  ) {}

  /**
   * Player (OPEN_MATCH) atau Captain/Manager/Creator (FEO_MATCH / MINI_LEAGUE)
   * mendaftar ke event.
   */
  @Post(':id/apply')
  @UseGuards(JwtAuthGuard)
  async applyToEvent(
    @Param('id', ParseUUIDPipe) eventId: string,
    @Req() req: any,
    @Body() dto: ApplyEventDto,
  ) {
    const customerId: string = req.user.id ?? req.user.sub;
    return this.eventRegistrationsService.applyToEvent(eventId, customerId, dto);
  }

  @Get('public')
  async getPublicEvents(
    @Query('location') location?: string,
    @Query('date') date?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.eventRegistrationsService.getPublicEvents({
      location,
      date,
      type,
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 12,
    });
  }

  @Get('public/:slug')
  async getPublicEventDetail(@Param('slug') slug: string) {
    return this.eventRegistrationsService.getPublicEventDetail(slug);
  }

  @Post('sparing')
  @UseGuards(JwtAuthGuard)
  async createSparingEvent(@Req() req: any, @Body() dto: CreateSparingDto) {
    const customerId: string = req.user.id ?? req.user.sub;
    return this.eventRegistrationsService.createSparingEvent(customerId, dto);
  }

  @Get('my-sparing')
  @UseGuards(JwtAuthGuard)
  async getMySparingEvents(@Req() req: any) {
    const customerId: string = req.user.id ?? req.user.sub;
    return this.eventRegistrationsService.getMySparingEvents(customerId);
  }

  @Post(':id/unlock-premium')
  @UseGuards(JwtAuthGuard)
  async unlockPremiumForEvent(@Param('id', ParseUUIDPipe) eventId: string, @Req() req: any) {
    const customerId: string = req.user.id ?? req.user.sub;
    return this.eventRegistrationsService.unlockPremiumForEvent(eventId, customerId);
  }

  @Patch(':id/details')
  @UseGuards(JwtAuthGuard)
  updateEventDetails(
    @Param('id', ParseUUIDPipe) eventId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateEventInfoDto,
  ) {
    return this.eventScheduleService.updateEventDetails(eventId, userId, dto);
  }

  @Get(':id/my-registration')
  @UseGuards(OptionalJwtAuthGuard)
  async getMyEventRegistration(@Param('id', ParseUUIDPipe) eventId: string, @Req() req: any) {
    const customerId: string | undefined = req.user?.id ?? req.user?.sub;
    if (!customerId) return null;
    return this.eventRegistrationsService.getMyEventRegistration(eventId, customerId);
  }

  // Kapten/Owner melihat undangan event masuk untuk tim yang dikelola
  @Get('team-invitations/me')
  @UseGuards(JwtAuthGuard)
  async getMyTeamEventInvitations(@Req() req: any) {
    const customerId: string = req.user.id ?? req.user.sub;
    return this.eventRegistrationsService.getMyTeamEventInvitations(customerId);
  }

  // Kapten/Owner ACC atau Tolak undangan event dari EO
  @Patch('team-invitations/:registrationId/respond')
  @UseGuards(JwtAuthGuard)
  async respondToTeamEventInvitation(
    @Param('registrationId', ParseUUIDPipe) registrationId: string,
    @Req() req: any,
    @Body() body: { action: 'ACCEPT' | 'REJECT'; paymentProofUrl?: string },
  ) {
    const customerId: string = req.user.id ?? req.user.sub;
    return this.eventRegistrationsService.respondToTeamEventInvitation(
      registrationId,
      customerId,
      body.action,
      body.paymentProofUrl,
    );
  }

  /**
   * Dashboard Owner EO: melihat daftar pendaftar, status pembayaran,
   * sisa kuota, dan kalkulasi Financial Matrix.
   */
  @Get(':slug/manage')
  @UseGuards(JwtAuthGuard, EventOwnerGuard)
  async getOwnerEventDashboard(@Param('slug') slug: string) {
    return this.eventRegistrationsService.getEventOwnerOverview(slug);
  }

  /**
   * Dashboard Owner EO: konfirmasi / tolak / batalkan pendaftaran peserta.
   */
  @Patch(':id/registrations/:registrationId/status')
  @UseGuards(JwtAuthGuard, EventOwnerGuard)
  async updateRegistrationStatus(
    @Param('id', ParseUUIDPipe) eventId: string,
    @Param('registrationId', ParseUUIDPipe) registrationId: string,
    @Body() dto: UpdateRegistrationStatusDto,
  ) {
    return this.eventRegistrationsService.updateRegistrationStatus(eventId, registrationId, dto);
  }

  @Patch(':id/lock')
  @UseGuards(JwtAuthGuard, EventOwnerGuard)
  async toggleRegistrationLock(
    @Param('id', ParseUUIDPipe) eventId: string,
    @Body() dto: ToggleRegistrationLockDto,
  ) {
    return this.eventRegistrationsService.toggleRegistrationLock(eventId, dto.isRegistrationLocked);
  }

  @Patch(':id/cancel')
  @UseGuards(JwtAuthGuard, EventOwnerGuard)
  async cancelEvent(@Param('id', ParseUUIDPipe) eventId: string, @Body('reason') reason?: string) {
    return this.eventRegistrationsService.cancelEvent(eventId, reason);
  }

  @Patch(':id/registrations/:registrationId/approve')
  @UseGuards(JwtAuthGuard, EventOwnerGuard)
  async approveRegistration(
    @Param('id', ParseUUIDPipe) eventId: string,
    @Param('registrationId', ParseUUIDPipe) registrationId: string,
  ) {
    return this.eventRegistrationsService.approveRegistration(eventId, registrationId);
  }

  @Patch(':id/registrations/:registrationId/reject')
  @UseGuards(JwtAuthGuard, EventOwnerGuard)
  async rejectRegistration(
    @Param('id', ParseUUIDPipe) eventId: string,
    @Param('registrationId', ParseUUIDPipe) registrationId: string,
  ) {
    return this.eventRegistrationsService.rejectRegistration(eventId, registrationId);
  }

  @Post(':id/registrations/manual')
  @UseGuards(JwtAuthGuard, EventOwnerGuard)
  async addManualParticipant(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) eventId: string,
    @Body() dto: ManualAddParticipantDto,
  ) {
    const eoCustomerId = req.user.id ?? req.user.sub;
    return this.eventRegistrationsService.addManualParticipant(eventId, eoCustomerId, dto);
  }

  @Delete(':id/registrations/:registrationId')
  @UseGuards(JwtAuthGuard, EventOwnerGuard)
  async removeConfirmedParticipant(
    @Param('id', ParseUUIDPipe) eventId: string,
    @Param('registrationId', ParseUUIDPipe) registrationId: string,
  ) {
    return this.eventRegistrationsService.removeConfirmedParticipant(eventId, registrationId);
  }

  /**
   * Dashboard Owner EO: update detail event, bannerUrl, regionId, status, atau biaya operasional.
   */
  @Patch(':id')
  @UseGuards(JwtAuthGuard, EventOwnerGuard)
  async updateEventByOwner(
    @Param('id', ParseUUIDPipe) eventId: string,
    @Req() req: any,
    @Body() dto: UpdateEventDto,
  ) {
    const userId: string = req.user.id ?? req.user.sub;
    return this.eventRegistrationsService.updateEventByOwner(eventId, dto, userId);
  }

  @Get(':id/schedule')
  async getEventSchedule(@Param('id', ParseUUIDPipe) eventId: string) {
    return this.eventScheduleService.getEventSchedule(eventId);
  }

  @Post(':id/schedule/generate')
  @UseGuards(JwtAuthGuard, EventOwnerGuard)
  async generateScheduleDraft(
    @Param('id', ParseUUIDPipe) eventId: string,
    @Body() dto: GenerateScheduleDto,
  ) {
    return this.eventScheduleService.generateScheduleDraft(eventId, dto);
  }

  @Patch(':id/schedule/publish')
  @UseGuards(JwtAuthGuard, EventOwnerGuard)
  async publishSchedule(
    @Param('id', ParseUUIDPipe) eventId: string,
    @CurrentUser('id') currentUserId: string,
  ) {
    return this.eventScheduleService.publishSchedule(eventId, currentUserId);
  }
}
