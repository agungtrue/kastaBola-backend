import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OpenMatch, OpenMatchStatus } from './entities/open-match.entity.js';
import { CreateOpenMatchDto } from './dto/open-match.dto.js';
import { VenuesService } from '../venues/venues.service.js';

@Injectable()
export class OpenMatchesService {
  constructor(
    @InjectRepository(OpenMatch)
    private readonly openMatchRepo: Repository<OpenMatch>,
    private readonly venuesService: VenuesService,
  ) {}

  async create(hostPlayerId: string, dto: CreateOpenMatchDto): Promise<OpenMatch> {
    const openMatch = this.openMatchRepo.create({
      ...dto,
      hostPlayerId,
      filledSlots: 1,
      status: OpenMatchStatus.OPEN,
    });

    const saved = await this.openMatchRepo.save(openMatch);
    
    await this.venuesService.incrementMatchCount(dto.venueId);
    
    return saved;
  }

  async findAvailable(): Promise<OpenMatch[]> {
    return await this.openMatchRepo.find({
      where: { status: OpenMatchStatus.OPEN },
      relations: {
        venue: true
      },
      order: { matchDate: 'ASC' },
    });
  }

  async joinMatch(matchId: string): Promise<OpenMatch> {
    const match = await this.openMatchRepo.findOne({ where: { id: matchId } });
    if (!match) throw new NotFoundException('Match tidak ditemukan');
    if (match.status !== OpenMatchStatus.OPEN) {
      throw new BadRequestException('Match sudah penuh atau selesai');
    }

    match.filledSlots += 1;
    if (match.filledSlots >= match.totalSlots) {
      match.status = OpenMatchStatus.FULL;
    }

    return await this.openMatchRepo.save(match);
  }
}