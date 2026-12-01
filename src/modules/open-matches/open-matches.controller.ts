import { Controller, Post, Get, Param, Body, UseGuards, Request } from '@nestjs/common';
import { OpenMatchesService } from './open-matches.service.js';
import { CreateOpenMatchDto } from './dto/open-match.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

@Controller('open-matches')
export class OpenMatchesController {
  constructor(private readonly openMatchesService: OpenMatchesService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  async create(@Request() req: any, @Body() dto: CreateOpenMatchDto) {
    return await this.openMatchesService.create(req.user.id, dto);
  }

  @Get('vacant')
  async getVacantMatches() {
    return await this.openMatchesService.findAvailable();
  }

  @Post(':id/join')
  @UseGuards(JwtAuthGuard)
  async join(@Param('id') id: string) {
    return await this.openMatchesService.joinMatch(id);
  }
}