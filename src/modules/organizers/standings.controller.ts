import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { StandingsService } from './standings.service.js';
import {
  SeedKnockoutDto,
  UpdateMatchScoreDto,
} from './dto/standings-and-match.dto.js';

@Controller('events/:eventId')
export class StandingsController {
  constructor(private readonly standingsService: StandingsService) {}

  /**
   * Publik: Klasemen turnamen untuk tab Klasemen di /e/[slug]
   */
  @Get('standings')
  async getStandings(@Param('eventId', ParseUUIDPipe) eventId: string) {
    return await this.standingsService.getEventStandings(eventId);
  }

  /**
   * EO Protected: Update status laga (LIVE / FINISHED / WO) & skor pertandingan
   */
  @UseGuards(JwtAuthGuard)
  @Patch('matches/:matchId/score')
  async updateMatchScore(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Param('matchId', ParseUUIDPipe) matchId: string,
    @Req() req: { user: { id: string } },
    @Body() dto: UpdateMatchScoreDto,
  ) {
    const match = await this.standingsService.updateMatchScore(
      eventId,
      matchId,
      req.user.id,
      dto,
    );
    return {
      message: 'Skor dan status pertandingan berhasil diperbarui.',
      data: match,
    };
  }

  /**
   * EO Protected: Konfirmasi / Override Top 4 ke Semifinal
   */
  @UseGuards(JwtAuthGuard)
  @Post('standings/seed-knockout')
  async seedKnockout(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body() dto: SeedKnockoutDto,
  ) {
    await this.standingsService.seedKnockoutFromStandings(
      eventId,
      undefined,
      undefined,
      dto.qualifiedTeamIds,
    );
    return {
      message: 'Slot Semifinal Top 4 berhasil diperbarui.',
    };
  }

  @Get('knockout-bracket')
  getKnockoutBracket(@Param('eventId', ParseUUIDPipe) eventId: string) {
    return this.standingsService.getEventKnockoutBracket(eventId);
  }
}