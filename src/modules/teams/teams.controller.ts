import {
  Controller,
  Get,
  Delete,
  Post,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  Query,
  UseGuards,
  Request,
  Req,
  ParseUUIDPipe,
  Patch,
} from '@nestjs/common';
import { TeamsService } from './teams.service.js';
import { PlayersService } from '../players/players.service.js';
import { AddPlayerDto } from '../players/dto/add-player.dto.js';
import { CreateTeamDto } from './dto/create-team.dto.js';
import { CreatePlayerDto } from '../players/dto/create-player.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { SearchTeamsForEoDto } from './dto/search-teams-for-eo.dto.js';
import { AddCustomTeamRosterDto } from './dto/manage-custom-roster.dto.js';
import { UpdateTeamDto } from './dto/update-team.dto.js';
import { TeamPlayerRole } from '@/common/enums/identity.enum.js';

@Controller('teams')
export class TeamsController {
  constructor(
    private readonly teamsService: TeamsService,
    private readonly playersService: PlayersService,
  ) {}

  // POST /api/teams -> Buat profil tim baru
  @Post()
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async createTeam(@Body() createTeamDto: CreateTeamDto, @Request() req: any) {
    return await this.teamsService.createTeam(createTeamDto, req.user.id);
  }

  @Get('my-teams')
  @UseGuards(JwtAuthGuard)
  async getMyTeams(@Request() req: any) {
    return this.teamsService.getMyTeams(req.user?.id || null);
  }
  @Get('search-player')
  @UseGuards(JwtAuthGuard)
  async searchPlayer(@Query('identifier') identifier: string) {
    // invite from dashboard page
    return this.playersService.searchCustomerForInvite(identifier);
  }

  @Get('search-for-eo')
  @UseGuards(JwtAuthGuard)
  async searchTeamsForEo(@Req() req: any, @Query() dto: SearchTeamsForEoDto) {
    const customerId = req.user.id ?? req.user.sub;
    return this.teamsService.searchTeamsForEo(customerId, dto);
  }

  @Get('players/search')
  @UseGuards(JwtAuthGuard)
  async searchPlayersForRoster(@Query('q') q: string) {
    // invite from event manage page
    return this.teamsService.searchPlayersForRoster(q);
  }

  @Get('public')
  async getPublicTeams(
    @Query('search') search?: string,
    @Query('region') region?: string,
    @Query('status') status?: string,
    @Query('sortBy') sortBy?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.teamsService.getPublicTeams({
      search,
      region,
      status,
      sortBy,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 12,
    });
  }

  // GET /api/teams/:slug -> Get profil publik tim + Roster Pemain + Stats
  @Get(':slug')
  // @UseGuards(JwtAuthGuard)
  async getTeamBySlug(@Param('slug') slug: string) {
    return await this.teamsService.findBySlug(slug);
  }

  @Get(':slug/matches')
  async getTeamMatches(
    @Param('slug') slug: string,
    @Query('result') result?: 'ALL' | 'WIN' | 'DRAW' | 'LOSS',
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return await this.teamsService.getTeamMatchHistory(slug, {
      result: result || 'ALL',
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 10,
    });
  }

  @Patch(':teamId')
  @UseGuards(JwtAuthGuard)
  async updateTeam(
    @Param('teamId', ParseUUIDPipe) teamId: string,
    @Body() updateTeamDto: UpdateTeamDto,
    @Req() req: any,
  ) {
    const customerId: string = req.user.id ?? req.user.sub;
    return await this.teamsService.updateTeam(teamId, customerId, updateTeamDto);
  }

  @Post(':teamId/players')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async addPlayer(@Param('teamId') teamId: string, @Body() dto: AddPlayerDto) {
    return this.playersService.addPlayerToTeam(teamId, dto);
  }

  @Patch(':teamId/players/:membershipId')
  @UseGuards(JwtAuthGuard)
  async updateTeamMember(
    @Param('teamId', ParseUUIDPipe) teamId: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Req() req: any,
    @Body()
    body: {
      jerseyNumber?: number | null;
      isActive?: boolean;
      role?: TeamPlayerRole;
    },
  ) {
    const customerId = req.user.id ?? req.user.sub;
    return this.playersService.updateTeamMember(
      teamId,
      membershipId,
      customerId,
      body,
    );
  }

  @Get(':teamId/roster')
  async getTeamRoster(@Param('teamId', ParseUUIDPipe) teamId: string) {
    return this.teamsService.getTeamRoster(teamId);
  }

  @Post(':teamId/roster')
  @UseGuards(JwtAuthGuard)
  async addPlayerToCustomTeam(
    @Req() req: any,
    @Param('teamId', ParseUUIDPipe) teamId: string,
    @Body() dto: AddCustomTeamRosterDto,
  ) {
    const customerId = req.user.id ?? req.user.sub;
    return this.teamsService.addPlayerToCustomTeam(customerId, teamId, dto);
  }

  @Delete(':teamId/roster/:playerId')
  @UseGuards(JwtAuthGuard)
  async removePlayerFromCustomTeam(
    @Req() req: any,
    @Param('teamId', ParseUUIDPipe) teamId: string,
    @Param('playerId', ParseUUIDPipe) playerId: string,
  ) {
    const customerId = req.user.id ?? req.user.sub;
    return this.teamsService.removePlayerFromCustomTeam(customerId, teamId, playerId);
  }

  // Pemain mengajukan request bergabung ke tim
  @Post(':teamId/join-requests')
  @UseGuards(JwtAuthGuard)
  async requestJoinTeam(
    @Param('teamId', ParseUUIDPipe) teamId: string,
    @Req() req: any,
    @Body('jerseyNumber') jerseyNumber?: number,
  ) {
    const customerId = req.user.id ?? req.user.sub;
    return this.playersService.requestJoinTeam(
      teamId,
      customerId,
      jerseyNumber ? Number(jerseyNumber) : undefined,
    );
  }

  // Kapten/Owner melihat daftar request join & pending invite
  @Get(':teamId/join-requests')
  @UseGuards(JwtAuthGuard)
  async getTeamJoinRequests(@Param('teamId', ParseUUIDPipe) teamId: string, @Req() req: any) {
    const customerId = req.user.id ?? req.user.sub;
    return this.playersService.getTeamMembershipRequests(teamId, customerId);
  }

  // Kapten/Owner ACC atau Tolak request join pemain
  @Patch(':teamId/join-requests/:membershipId')
  @UseGuards(JwtAuthGuard)
  async respondToJoinRequest(
    @Param('teamId', ParseUUIDPipe) teamId: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Req() req: any,
    @Body('action') action: 'APPROVE' | 'REJECT',
  ) {
    const customerId = req.user.id ?? req.user.sub;
    return this.playersService.respondToJoinRequest(teamId, membershipId, customerId, action);
  }

  @Patch(':teamId/settings')
  @UseGuards(JwtAuthGuard)
  async updateTeamSettings(
    @Param('teamId', ParseUUIDPipe) teamId: string,
    @Req() req: any,
    @Body()
    body: {
      openRecruitment?: boolean;
      openSparring?: boolean;
      homeground?: string;
      captainPhone?: string;
    },
  ) {
    const customerId = req.user.id ?? req.user.sub;
    return this.teamsService.updateTeamSettings(teamId, customerId, body);
  }
}
