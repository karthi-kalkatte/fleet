import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { FuelEntryStatus, UserRole } from '../generated/prisma/client.js';
import { CreateFuelEntryDto } from './dto/create-fuel-entry.dto.js';
import { RejectFuelEntryDto } from './dto/reject-fuel-entry.dto.js';
import { FuelService } from './fuel.service.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

const ADMIN_ROLES = [
  UserRole.SUPER_ADMIN,
  UserRole.MANAGER,
  UserRole.ACCOUNTANT,
];

@Controller('fuel')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FuelController {
  constructor(private readonly fuelService: FuelService) {}

  @Post('entries')
  @Roles(
    UserRole.DRIVER,
    UserRole.SUPER_ADMIN,
    UserRole.MANAGER,
    UserRole.ACCOUNTANT,
  )
  create(@Body() dto: CreateFuelEntryDto, @CurrentUser() user: AuthUser) {
    return this.fuelService.create(dto, user);
  }

  @Get('entries/mine')
  @Roles(UserRole.DRIVER)
  listMine(@CurrentUser() user: AuthUser) {
    return this.fuelService.listMine(user);
  }

  @Get('entries')
  @Roles(...ADMIN_ROLES)
  listEntries(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: FuelEntryStatus,
    @Query('vehicleId') vehicleId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.fuelService.listEntries(user, { status, vehicleId, from, to });
  }

  @Get('summary')
  @Roles(...ADMIN_ROLES)
  getSummary(
    @CurrentUser() user: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.fuelService.getSummary(user, from, to);
  }

  @Get('vehicles/:id/history')
  @Roles(...ADMIN_ROLES)
  getVehicleHistory(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.fuelService.getVehicleHistory(id, user);
  }

  @Get('entries/:id/receipt-url')
  @Roles(...ADMIN_ROLES, UserRole.DRIVER)
  getReceiptUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.fuelService.getReceiptUrl(id, user);
  }

  @Patch('entries/:id')
  @Roles(...ADMIN_ROLES)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      volumeLiters?: number;
      unitPrice?: number;
      odometer?: number;
      fuelStation?: string | null;
      isFullTank?: boolean;
    },
    @CurrentUser() user: AuthUser,
  ) {
    return this.fuelService.update(id, body, user);
  }

  @Patch('entries/:id/approve')
  @Roles(...ADMIN_ROLES)
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.fuelService.approve(id, user);
  }

  @Patch('entries/:id/reject')
  @Roles(...ADMIN_ROLES)
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectFuelEntryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.fuelService.reject(id, dto.reason, user);
  }
}
