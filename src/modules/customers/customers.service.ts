import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Customer } from './entities/customer.entity.js';
import { UpdateCustomerDto } from './dto/update-customer.dto.js';

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,
  ) {}

  async getProfile(customerId: string) {
    const customer = await this.customerRepository.findOne({
      where: { id: customerId },
      relations: {
        team: true,
        players: {
          teamPlayers: true,
        },
      },
    });

    if (!customer) throw new NotFoundException('Profil customer tidak ditemukan.');
    const { passwordHash, ...result } = customer;
    return result;
  }

  async updateProfile(customerId: string, dto: UpdateCustomerDto) {
    const customer = await this.customerRepository.findOne({ where: { id: customerId } });
    if (!customer) throw new NotFoundException('Profil customer tidak ditemukan.');

    // Validasi aturan Favorite Clubs (Max 3, Max 1 Main Club)
    if (dto.favoriteClubs) {
      if (dto.favoriteClubs.length > 3) {
        throw new Error('Maksimal hanya 3 klub favorit yang dapat dipilih.');
      }
      const mainClubsCount = dto.favoriteClubs.filter((c) => c.isMain).length;
      if (mainClubsCount > 1) {
        throw new Error('Hanya boleh ada 1 klub utama (Main Favorite Club).');
      }
    }

    Object.assign(customer, dto);
    const updated = await this.customerRepository.save(customer);

    const { passwordHash, ...result } = updated;
    return result;
  }
}