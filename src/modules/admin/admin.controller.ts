import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { StaffGuard } from './guards/staff.guard.js';
import { AdminService } from './admin.service.js';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { EventStatus } from '../../common/enums/identity.enum.js';
import { AdminEventsQueryDto } from './dto/admin-events-query.dto.js';
import { AdminOrganizersQueryDto } from './dto/admin-organizers-query.dto.js';

@Controller('admin')
@UseGuards(JwtAuthGuard, StaffGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('customers')
  getCustomers(
    @Query() query: PaginationQueryDto,
    @Query('status') status?: 'ACTIVE' | 'INACTIVE',
  ) {
    return this.adminService.getCustomers({
      page: query.page ?? 1,
      limit: query.limit ?? 10,
      search: query.search,
      status,
    });
  }

  @Get('teams')
  getTeams(@Query() query: PaginationQueryDto) {
    return this.adminService.getTeams({
      page: query.page ?? 1,
      limit: query.limit ?? 10,
      search: query.search,
    });
  }

  @Get('events')
  getEvents(@Query() query: AdminEventsQueryDto, @Query('status') status?: EventStatus) {
    return this.adminService.getEvents({
      page: query.page ?? 1,
      limit: query.limit ?? 10,
      search: query.search,
      status,
    });
  }

  @Get('organizers')
  getOrganizers(@Query() query: AdminOrganizersQueryDto) {
    return this.adminService.getOrganizers({
      page: query.page ?? 1,
      limit: query.limit ?? 10,
      search: query.search,
      status: query.status,
    });
  }
}
