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
import { AttendanceService } from './attendance.service.js';
import { CheckInDto } from './dto/check-in.dto.js';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto.js';
import { RejectLeaveRequestDto } from './dto/reject-leave-request.dto.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

@Controller('attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get('me')
  @Roles(UserRole.DRIVER)
  getMine(
    @CurrentUser() user: AuthUser,
    @Query('timezoneOffsetMinutes') timezoneOffsetMinutes?: string,
  ) {
    return this.attendanceService.getMine(
      user,
      timezoneOffsetMinutes === undefined ? 0 : Number(timezoneOffsetMinutes),
    );
  }

  @Post('check-in')
  @Roles(UserRole.DRIVER)
  checkIn(@Body() dto: CheckInDto, @CurrentUser() user: AuthUser) {
    return this.attendanceService.checkIn(dto, user);
  }

  @Post('check-out')
  @Roles(UserRole.DRIVER)
  checkOut(@CurrentUser() user: AuthUser) {
    return this.attendanceService.checkOut(user);
  }

  @Get('leaves/mine')
  @Roles(UserRole.DRIVER)
  listMyLeaveRequests(@CurrentUser() user: AuthUser) {
    return this.attendanceService.listMyLeaveRequests(user);
  }

  @Post('leaves')
  @Roles(UserRole.DRIVER)
  createLeaveRequest(
    @Body() dto: CreateLeaveRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendanceService.createLeaveRequest(dto, user);
  }

  @Get('leaves')
  @Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER)
  listLeaveRequests(@CurrentUser() user: AuthUser) {
    return this.attendanceService.listLeaveRequests(user);
  }

  @Patch('leaves/:id/approve')
  @Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER)
  approveLeaveRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendanceService.reviewLeaveRequest(id, true, undefined, user);
  }

  @Patch('leaves/:id/reject')
  @Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER)
  rejectLeaveRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectLeaveRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendanceService.reviewLeaveRequest(
      id,
      false,
      dto.reason,
      user,
    );
  }
}
