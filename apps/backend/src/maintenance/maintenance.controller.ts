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
import { UserRole } from '../generated/prisma/client.js';
import { CompleteMaintenanceRecordDto } from './dto/complete-maintenance-record.dto.js';
import { CreateMaintenanceRecordDto } from './dto/create-maintenance-record.dto.js';
import { MaintenanceService } from './maintenance.service.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

@Controller('maintenance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER)
export class MaintenanceController {
  constructor(private readonly maintenanceService: MaintenanceService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query('vehicleId') vehicleId?: string) {
    return this.maintenanceService.list(user, vehicleId);
  }

  @Post()
  create(
    @Body() dto: CreateMaintenanceRecordDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.maintenanceService.create(dto, user);
  }

  @Patch(':id/start')
  start(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.maintenanceService.start(id, user);
  }

  @Patch(':id/complete')
  complete(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteMaintenanceRecordDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.maintenanceService.complete(id, dto, user);
  }

  @Patch(':id/cancel')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.maintenanceService.cancel(id, user);
  }
}
