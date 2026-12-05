import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { UserRole } from '../generated/prisma/client.js';
import { ReportsService } from './reports.service.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.ACCOUNTANT)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('summary')
  getSummary(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @CurrentUser() _user?: AuthUser,
  ) {
    return this.reportsService.getSummary(from, to);
  }

  @Get('driver-summary')
  @Roles(UserRole.DRIVER)
  getDriverSummary(@CurrentUser() user: AuthUser) {
    return this.reportsService.getDriverSummary(user.id);
  }
}
