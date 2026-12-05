import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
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
import {
  CreateAdvanceRequestDto,
  ReviewAdvanceRequestDto,
} from './dto/advance-request.dto.js';
import { CreateAdvanceDto } from './dto/create-advance.dto.js';
import { CreateAttendanceDto } from './dto/create-attendance.dto.js';
import { CreateCompensationDto } from './dto/create-compensation.dto.js';
import { CreatePayrollAdjustmentDto } from './dto/create-payroll-adjustment.dto.js';
import { CreatePayrollPeriodDto } from './dto/create-payroll-period.dto.js';
import {
  RecordAdvanceRepaymentDto,
  RecordPaymentDto,
} from './dto/record-payment.dto.js';
import { PayrollService } from './payroll.service.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

const ADMIN_ROLES = [
  UserRole.SUPER_ADMIN,
  UserRole.MANAGER,
  UserRole.ACCOUNTANT,
];

@Controller('payroll')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  @Get('me')
  @Roles(UserRole.DRIVER)
  getMyStatements(@CurrentUser() user: AuthUser) {
    return this.payrollService.getMyStatements(user);
  }

  @Post('advance-requests')
  @Roles(UserRole.DRIVER)
  requestAdvance(
    @Body() dto: CreateAdvanceRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.requestAdvance(dto, user);
  }

  @Get('advance-requests/me')
  @Roles(UserRole.DRIVER)
  listMyAdvanceRequests(@CurrentUser() user: AuthUser) {
    return this.payrollService.listMyAdvanceRequests(user);
  }

  @Get('advance-requests')
  @Roles(...ADMIN_ROLES)
  listAdvanceRequests(@CurrentUser() user: AuthUser) {
    return this.payrollService.listAdvanceRequests(user);
  }

  @Patch('advance-requests/:id/approve')
  @Roles(...ADMIN_ROLES)
  approveAdvanceRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewAdvanceRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.reviewAdvanceRequest(id, 'approve', dto, user);
  }

  @Patch('advance-requests/:id/reject')
  @Roles(...ADMIN_ROLES)
  rejectAdvanceRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewAdvanceRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.reviewAdvanceRequest(id, 'reject', dto, user);
  }

  @Get('compensations')
  @Roles(...ADMIN_ROLES)
  listCompensations(@Query('driverId') driverId?: string) {
    return this.payrollService.listCompensations(driverId);
  }

  @Post('compensations')
  @Roles(...ADMIN_ROLES)
  createCompensation(
    @Body() dto: CreateCompensationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.createCompensation(dto, user);
  }

  @Get('attendance')
  @Roles(...ADMIN_ROLES)
  listAttendance(
    @Query('year', ParseIntPipe) year: number,
    @Query('month', ParseIntPipe) month: number,
    @Query('driverId') driverId?: string,
  ) {
    return this.payrollService.listAttendance(year, month, driverId);
  }

  @Post('attendance')
  @Roles(...ADMIN_ROLES)
  recordAttendance(
    @Body() dto: CreateAttendanceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.recordAttendance(dto, user);
  }

  @Get('periods')
  @Roles(...ADMIN_ROLES)
  listPeriods() {
    return this.payrollService.listPeriods();
  }

  @Post('periods')
  @Roles(...ADMIN_ROLES)
  createPeriod(
    @Body() dto: CreatePayrollPeriodDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.createPeriod(dto, user);
  }

  @Get('periods/:id')
  @Roles(...ADMIN_ROLES)
  getPeriod(@Param('id', ParseUUIDPipe) id: string) {
    return this.payrollService.getPeriod(id);
  }

  @Post('periods/:id/adjustments')
  @Roles(...ADMIN_ROLES)
  addAdjustment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePayrollAdjustmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.addAdjustment(id, dto, user);
  }

  @Post('periods/:id/generate')
  @Roles(...ADMIN_ROLES)
  generatePeriod(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.generatePeriod(id, user);
  }

  @Post('periods/:id/approve')
  @Roles(...ADMIN_ROLES)
  approvePeriod(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.approvePeriod(id, user);
  }

  @Post('periods/:id/lock')
  @Roles(...ADMIN_ROLES)
  lockPeriod(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.lockPeriod(id, user);
  }

  @Get('advances')
  @Roles(...ADMIN_ROLES, UserRole.DRIVER)
  listAdvances(@CurrentUser() user: AuthUser) {
    return this.payrollService.listAdvances(user);
  }

  @Post('advances')
  @Roles(...ADMIN_ROLES)
  createAdvance(@Body() dto: CreateAdvanceDto, @CurrentUser() user: AuthUser) {
    return this.payrollService.createAdvance(dto, user);
  }

  @Post('advances/:id/repayments')
  @Roles(...ADMIN_ROLES)
  recordAdvanceRepayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordAdvanceRepaymentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.recordAdvanceRepayment(id, dto, user);
  }

  @Post('entries/:id/payments')
  @Roles(...ADMIN_ROLES)
  createPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordPaymentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.createPayment(id, dto, user);
  }
}
