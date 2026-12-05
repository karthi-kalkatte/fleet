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
import { FINANCE_ROLES, OPS_ROLES } from '../common/roles.js';
import type { AuthUser } from '../common/roles.js';
import { BookingsService } from './bookings.service.js';
import {
  AssignBookingDto,
  BookingQueryDto,
  CreateBookingDto,
  UpdateBookingDto,
} from './dto/booking.dto.js';

@Controller('bookings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  @Roles(...FINANCE_ROLES)
  findAll(@Query() query: BookingQueryDto) {
    return this.bookings.findAll(query);
  }

  @Get('schedule')
  @Roles(...OPS_ROLES)
  schedule(@Query() query: BookingQueryDto) {
    return this.bookings.schedule(query);
  }

  @Get(':id')
  @Roles(...FINANCE_ROLES)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.findOne(id);
  }

  @Post()
  @Roles(...OPS_ROLES)
  create(@Body() dto: CreateBookingDto, @CurrentUser() user: AuthUser) {
    return this.bookings.create(dto, user);
  }

  @Patch(':id')
  @Roles(...OPS_ROLES)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBookingDto) {
    return this.bookings.update(id, dto);
  }

  @Post(':id/assign')
  @Roles(...OPS_ROLES)
  assign(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignBookingDto) {
    return this.bookings.assign(id, dto);
  }

  @Post(':id/cancel')
  @Roles(...OPS_ROLES)
  cancel(@Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.cancel(id);
  }

  @Post(':id/create-trip')
  @Roles(...OPS_ROLES)
  createTrip(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.bookings.createTrip(id, user);
  }
}
