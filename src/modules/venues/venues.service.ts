import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Venue } from './entities/venue.entity.js';

export class CreateVenueDto {
  name: string;
  address: string;
  city?: string;
}

@Injectable()
export class VenuesService {
  constructor(
    @InjectRepository(Venue)
    private readonly venueRepo: Repository<Venue>,
  ) {}

  async create(dto: CreateVenueDto): Promise<Venue> {
    const venue = this.venueRepo.create(dto);
    return await this.venueRepo.save(venue);
  }

  async findAll(): Promise<Venue[]> {
    return await this.venueRepo.find({
      order: { totalMatchesCreated: 'DESC' },
    });
  }

  // Dipanggil saat pertandingan/open match dibuat di venue ini
  async incrementMatchCount(venueId: string): Promise<void> {
    await this.venueRepo.increment({ id: venueId }, 'totalMatchesCreated', 1);
  }
}