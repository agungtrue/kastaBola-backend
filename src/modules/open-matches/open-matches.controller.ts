import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  ParseUUIDPipe,
  UseGuards,
  Req,
} from '@nestjs/common';
import { OpenMatchesService } from './open-matches.service.js';
import {
  DraftSquadsDto,
  MoveSquadMemberDto,
  CreateQuickMatchDto,
  GenerateOpenMatchScheduleDto,
} from './dto/open-match.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { UpdateOpenMatchSquadDto } from './dto/update-open-match-squad.dto.js';
// import { EventOwnerGuard } from '../organizers/guards/event-owner.guard.js';

@Controller('events/:eventId/open-match')
export class OpenMatchesController {
  constructor(private readonly openMatchesService: OpenMatchesService) {}

  /**
   * 1. GET /events/:eventId/open-match/squads
   * Ambil semua squad rompi beserta members + daftar unassignedPlayers (CONFIRMED yang belum masuk squad).
   */
  @Get('squads')
  getSquads(@Param('eventId', ParseUUIDPipe) eventId: string) {
    return this.openMatchesService.getSquads(eventId);
  }

  @Patch('squads/:squadId')
  @UseGuards(JwtAuthGuard)
  async updateSquad(
    @Param('eventId') eventId: string,
    @Param('squadId') squadId: string,
    @Body() dto: UpdateOpenMatchSquadDto,
    @Req() req: any,
  ) {
    const userId = req.user.id; // sesuaikan jika pakai req.user.sub
    return this.openMatchesService.updateSquad(eventId, squadId, userId, dto);
  }

  /**
   * 2. POST /events/:eventId/open-match/squads/draft
   * Buat atau reset 2–6 squad rompi (AUTO_SHUFFLE atau EMPTY).
   */
  // @UseGuards(JwtAuthGuard, EventOwnerGuard)
  @UseGuards(JwtAuthGuard)
  @Post('squads/draft')
  draftSquads(@Param('eventId', ParseUUIDPipe) eventId: string, @Body() dto: DraftSquadsDto) {
    return this.openMatchesService.draftSquads(eventId, dto);
  }

  /**
   * 3. PATCH /events/:eventId/open-match/squads/members/move
   * Pindahkan pemain antar squad rompi, atau keluarkan ke unassigned (targetSquadId: null).
   */
  @UseGuards(JwtAuthGuard)
  @Patch('squads/members/move')
  moveMember(@Param('eventId', ParseUUIDPipe) eventId: string, @Body() dto: MoveSquadMemberDto) {
    return this.openMatchesService.moveMember(eventId, dto);
  }

  /**
   * 4. POST /events/:eventId/open-match/matches/quick
   * Mode bergilir: buat 1 match cepat (homeSquadId vs awaySquadId) + copy anggota ke match_lineups.
   */
  @UseGuards(JwtAuthGuard)
  @Post('matches/quick')
  createQuickMatch(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body() dto: CreateQuickMatchDto,
  ) {
    return this.openMatchesService.createQuickMatch(eventId, dto);
  }

  /**
   * 5. POST /events/:eventId/open-match/matches/generate
   * Mode semi-FEO: generate jadwal otomatis (Round Robin / League + Knockout) dari squad yang ada.
   */
  @UseGuards(JwtAuthGuard)
  @Post('matches/generate')
  generateSchedule(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body() dto: GenerateOpenMatchScheduleDto,
  ) {
    return this.openMatchesService.generateSchedule(eventId, dto);
  }

  @Post('matches/publish')
  @UseGuards(JwtAuthGuard)
  async publishSchedule(@Param('eventId') eventId: string, @Req() req: any) {
    return this.openMatchesService.publishSchedule(eventId, req.user.id);
  }

  /**
   * 6. GET /events/:eventId/open-match/recap
   * Ringkasan siap share: klasemen squad, juara sesi, MVP sesi, top skor & statistik.
   */
  @Get('recap')
  getRecap(@Param('eventId', ParseUUIDPipe) eventId: string) {
    return this.openMatchesService.getRecap(eventId);
  }
}
