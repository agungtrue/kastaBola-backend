import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Team } from '../entities/team.entity.js';
import { TeamPlayer } from '../../players/entities/team_players.entity.js';
import { TeamPlayerRole } from '../../../common/enums/identity.enum.js';

@Injectable()
export class TeamRepresentativeGuard implements CanActivate {
  constructor(
    @InjectRepository(Team)
    private readonly teamRepository: Repository<Team>,
    @InjectRepository(TeamPlayer)
    private readonly teamPlayerRepository: Repository<TeamPlayer>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const customerId: string | undefined =
      request.user?.id ?? request.user?.sub;

    if (!customerId) {
      throw new UnauthorizedException('Autentikasi diperlukan.');
    }

    const teamId: string | undefined =
      request.params?.teamId ?? request.body?.teamId;

    if (!teamId) {
      throw new ForbiddenException('Parameter Team ID tidak ditemukan.');
    }

    const team = await this.verifyTeamRepresentative(customerId, teamId);
    request.team = team;
    return true;
  }

  async verifyTeamRepresentative(
    customerId: string,
    teamId: string,
  ): Promise<Team> {
    const team = await this.teamRepository.findOne({
      where: { id: teamId },
    });

    if (!team) {
      throw new NotFoundException('Tim tidak ditemukan.');
    }

    if (team.createdById === customerId) {
      return team;
    }

    const activeRep = await this.teamPlayerRepository
      .createQueryBuilder('tp')
      .innerJoin('tp.player', 'player')
      .where('tp.teamId = :teamId', { teamId })
      .andWhere('tp.isActive = :isActive', { isActive: true })
      .andWhere('player.customerId = :customerId', { customerId })
      .andWhere('tp.role IN (:...roles)', {
        roles: [TeamPlayerRole.CAPTAIN, TeamPlayerRole.MANAGER],
      })
      .getOne();

    if (!activeRep) {
      throw new ForbiddenException(
        'Hanya pembuat tim, Captain, atau Manager aktif yang dapat mewakili tim ini.',
      );
    }

    return team;
  }
}