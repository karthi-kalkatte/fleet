import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { UserRole } from '../generated/prisma/client.js';
import { CreateExpenseDto } from './dto/create-expense.dto.js';
import { CreateReceiptUploadDto } from './dto/create-receipt-upload.dto.js';
import { RejectExpenseDto } from './dto/reject-expense.dto.js';
import { ExpensesService } from './expenses.service.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

@Controller('expenses')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Post('receipts/presign')
  @Roles(UserRole.DRIVER)
  createReceiptUploadUrl(
    @Body() dto: CreateReceiptUploadDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expensesService.createReceiptUploadUrl(dto, user);
  }

  @Post()
  @Roles(UserRole.DRIVER)
  create(
    @Body() dto: CreateExpenseDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expensesService.create(dto, user);
  }

  @Get()
  @Roles(
    UserRole.DRIVER,
    UserRole.SUPER_ADMIN,
    UserRole.MANAGER,
    UserRole.ACCOUNTANT,
  )
  findAll(@CurrentUser() user: AuthUser) {
    return this.expensesService.findAll(user);
  }

  @Get(':id/receipt-url')
  @Roles(
    UserRole.DRIVER,
    UserRole.SUPER_ADMIN,
    UserRole.MANAGER,
    UserRole.ACCOUNTANT,
  )
  getReceiptDownloadUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expensesService.getReceiptDownloadUrl(id, user);
  }

  @Get(':id')
  @Roles(
    UserRole.DRIVER,
    UserRole.SUPER_ADMIN,
    UserRole.MANAGER,
    UserRole.ACCOUNTANT,
  )
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expensesService.findOne(id, user);
  }

  @Patch(':id/approve')
  @Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.ACCOUNTANT)
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expensesService.approve(id, user);
  }

  @Patch(':id/reject')
  @Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.ACCOUNTANT)
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectExpenseDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expensesService.reject(id, dto.reason, user);
  }
}
