import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
  UseGuards,
  Request,
} from '@nestjs/common';
import { PlayersService } from './players.service.js';
import { UpdatePlayerDto } from './dto/update-player.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

@Controller('players')
export class PlayersController {
  constructor(private readonly playersService: PlayersService) {}

  @Get(':identifier')
  async getPlayerByIdentifier(@Param('identifier') identifier: string) {
    return this.playersService.getPlayerProfileByIdentifier(identifier);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  async updatePlayer(
    @Param('id') id: string,
    @Request() req: any,
    @Body() dto: UpdatePlayerDto,
  ) {
    return this.playersService.updatePlayerProfile(id, req.user.id, dto);
  }
}