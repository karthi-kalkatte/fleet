import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { UserRole } from '../generated/prisma/client.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CreateLocationDto } from './dto/create-location.dto.js';
import { AssignVehicleDto } from './dto/assign-vehicle.dto.js';
import { AssignRouteDto } from './dto/assign-route.dto.js';
import { LocationsService } from './locations.service.js';

@Controller('locations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @Get()
  @Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.DRIVER)
  findAll() {
    return this.locationsService.findAll();
  }

  @Get('unassigned')
  @Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER)
  unassigned() {
    return this.locationsService.unassigned();
  }

  @Get(':id/assignments')
  @Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER)
  assignments(@Param('id', ParseUUIDPipe) id: string) {
    return this.locationsService.assignments(id);
  }

  @Post()
  @Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER)
  create(@Body() dto: CreateLocationDto) {
    return this.locationsService.create(dto);
  }

  @Post(':id/vehicles')
  @Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER)
  assignVehicle(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignVehicleDto) {
    return this.locationsService.assignVehicle(id, dto.vehicleId);
  }

  @Delete(':id/vehicles/:vehicleId')
  @Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  unassignVehicle(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('vehicleId', ParseUUIDPipe) vehicleId: string,
  ) {
    return this.locationsService.unassignVehicle(id, vehicleId);
  }

  @Post(':id/routes')
  @Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER)
  assignRoute(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignRouteDto) {
    return this.locationsService.assignRoute(id, dto.bookingId);
  }

  @Delete(':id/routes/:bookingId')
  @Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  unassignRoute(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ) {
    return this.locationsService.unassignRoute(id, bookingId);
  }

  @Delete(':id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.locationsService.remove(id);
  }
}
