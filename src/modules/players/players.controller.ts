import { Controller, Get, Patch, Param, Body, UseGuards, Request, ParseUUIDPipe, Req } from '@nestjs/common';
import { PlayersService } from './players.service.js';
import { UpdatePlayerDto } from './dto/update-player.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

@Controller('players')
export class PlayersController {
  constructor(private readonly playersService: PlayersService) {}

  // Pemain melihat undangan masuk dari tim
  @Get('me/team-invitations')
  @UseGuards(JwtAuthGuard)
  async getMyTeamInvitations(@Req() req: any) {
    const customerId = req.user.id ?? req.user.sub;
    return this.playersService.getMyTeamInvitations(customerId);
  }

  // Pemain ACC / Tolak undangan dari tim
  @Patch('me/team-invitations/:membershipId')
  @UseGuards(JwtAuthGuard)
  async respondToTeamInvitation(
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Req() req: any,
    @Body('action') action: 'ACCEPT' | 'REJECT',
  ) {
    const customerId = req.user.id ?? req.user.sub;
    return this.playersService.respondToTeamInvitation(customerId, membershipId, action);
  }

  @Get(':identifier')
  async getPlayerByIdentifier(@Param('identifier') identifier: string) {
    return this.playersService.getPlayerProfileByIdentifier(identifier);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  async updatePlayer(@Param('id') id: string, @Request() req: any, @Body() dto: UpdatePlayerDto) {
    return this.playersService.updatePlayerProfile(id, req.user.id, dto);
  }
}
