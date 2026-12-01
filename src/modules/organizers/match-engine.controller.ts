import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { MatchEngineService } from './match-engine.service.js';
import { EventStatisticsService } from './event-statistics.service.js';
import {
  CreateMatchEventDto,
  SaveMatchLineupsDto,
  UpdateMatchPeriodDto,
} from './dto/match-engine.dto.js';

@Controller('events/:eventId')
export class MatchEngineController {
  constructor(
    private readonly matchEngineService: MatchEngineService,
    private readonly eventStatisticsService: EventStatisticsService,
  ) {}

  /**
   * Publik: Leaderboard statistik turnamen (Top Skor, Assist, Kiper, Bek, Kartu)
   */
  @Get('statistics')
  getEventStatistics(@Param('eventId', ParseUUIDPipe) eventId: string) {
    return this.eventStatisticsService.getEventStatistics(eventId);
  }

  /**
   * Publik: Detail pertandingan & timeline kejadian (gol, assist, kartu, lineup)
   */
  @Get('matches/:matchId')
  getPublicMatchDetail(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Param('matchId', ParseUUIDPipe) matchId: string,
  ) {
    return this.matchEngineService.getPublicMatchDetail(eventId, matchId);
  }

  /**
   * EO Protected: Ambil state lengkap Field Controller (Match, Lineups, Events)
   */
  @UseGuards(JwtAuthGuard)
  @Get('matches/:matchId/engine')
  getMatchEngineState(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Param('matchId', ParseUUIDPipe) matchId: string,
  ) {
    return this.matchEngineService.getMatchEngineState(eventId, matchId);
  }

  /**
   * EO Protected: Simpan susunan pemain yang hadir di lapangan
   */
  @UseGuards(JwtAuthGuard)
  @Put('matches/:matchId/lineups')
  saveMatchLineups(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Param('matchId', ParseUUIDPipe) matchId: string,
    @Req() req: { user: { id: string } },
    @Body() dto: SaveMatchLineupsDto,
  ) {
    return this.matchEngineService.saveMatchLineups(
      eventId,
      matchId,
      req.user.id,
      dto,
    );
  }

  /**
   * EO Protected: Kontrol fase waktu laga (1H, HT, 2H, FT)
   */
  @UseGuards(JwtAuthGuard)
  @Patch('matches/:matchId/period')
  updateMatchPeriod(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Param('matchId', ParseUUIDPipe) matchId: string,
    @Req() req: { user: { id: string } },
    @Body() dto: UpdateMatchPeriodDto,
  ) {
    return this.matchEngineService.updateMatchPeriod(
      eventId,
      matchId,
      req.user.id,
      dto,
    );
  }

  /**
   * EO Protected: Catat aksi lapangan (Goal + Assist, Save, Block, Card, Own Goal)
   */
  @UseGuards(JwtAuthGuard)
  @Post('matches/:matchId/events')
  recordMatchEvent(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Param('matchId', ParseUUIDPipe) matchId: string,
    @Req() req: { user: { id: string } },
    @Body() dto: CreateMatchEventDto,
  ) {
    return this.matchEngineService.recordMatchEvent(
      eventId,
      matchId,
      req.user.id,
      dto,
    );
  }

  /**
   * EO Protected: 1-Tap Undo kejadian terbaru
   */
  @UseGuards(JwtAuthGuard)
  @Delete('matches/:matchId/events/last')
  undoLastMatchEvent(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Param('matchId', ParseUUIDPipe) matchId: string,
    @Req() req: { user: { id: string } },
  ) {
    return this.matchEngineService.undoLastMatchEvent(
      eventId,
      matchId,
      req.user.id,
    );
  }

  /**
   * EO Protected: Hapus 1 log kejadian spesifik
   */
  @UseGuards(JwtAuthGuard)
  @Delete('matches/:matchId/events/:eventLogId')
  deleteMatchEvent(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Param('matchId', ParseUUIDPipe) matchId: string,
    @Param('eventLogId', ParseUUIDPipe) eventLogId: string,
    @Req() req: { user: { id: string } },
  ) {
    return this.matchEngineService.deleteMatchEvent(
      eventId,
      matchId,
      eventLogId,
      req.user.id,
    );
  }
}