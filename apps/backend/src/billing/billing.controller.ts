import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { FINANCE_ROLES } from '../common/roles.js';
import type { AuthUser } from '../common/roles.js';
import { BillingService } from './billing.service.js';
import {
  BillingQueryDto,
  CreateBillDto,
  CreateCustomerPaymentDto,
  CreateInvoiceDto,
  CreateSupplierPaymentDto,
} from './dto/billing.dto.js';

@Controller('billing')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...FINANCE_ROLES)
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('summary')
  summary() {
    return this.billing.summary();
  }

  @Get('invoices')
  listInvoices(@Query() query: BillingQueryDto) {
    return this.billing.listInvoices(query);
  }

  @Post('invoices')
  createInvoice(@Body() dto: CreateInvoiceDto, @CurrentUser() user: AuthUser) {
    return this.billing.createInvoice(dto, user);
  }

  @Post('invoices/:id/cancel')
  cancelInvoice(@Param('id', ParseUUIDPipe) id: string) {
    return this.billing.cancelInvoice(id);
  }

  @Get('bills')
  listBills(@Query() query: BillingQueryDto) {
    return this.billing.listBills(query);
  }

  @Post('bills')
  createBill(@Body() dto: CreateBillDto, @CurrentUser() user: AuthUser) {
    return this.billing.createBill(dto, user);
  }

  @Post('bills/:id/cancel')
  cancelBill(@Param('id', ParseUUIDPipe) id: string) {
    return this.billing.cancelBill(id);
  }

  @Get('payments/customer')
  listCustomerPayments() {
    return this.billing.listCustomerPayments();
  }

  @Post('payments/customer')
  recordCustomerPayment(@Body() dto: CreateCustomerPaymentDto, @CurrentUser() user: AuthUser) {
    return this.billing.recordCustomerPayment(dto, user);
  }

  @Get('payments/supplier')
  listSupplierPayments() {
    return this.billing.listSupplierPayments();
  }

  @Post('payments/supplier')
  recordSupplierPayment(@Body() dto: CreateSupplierPaymentDto, @CurrentUser() user: AuthUser) {
    return this.billing.recordSupplierPayment(dto, user);
  }
}
