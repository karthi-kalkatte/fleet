import { Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { InvoiceStatus, PaymentMethod } from '../../generated/prisma/client.js';

export class CreateInvoiceDto {
  @IsOptional() @IsUUID() bookingId?: string;
  /** Required unless a booking is supplied. */
  @IsOptional() @IsUUID() customerId?: string;
  /** Defaults to the booking's freight amount. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) subtotal?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) taxPercent?: number;
  @IsOptional() @Type(() => Date) @IsDate() dueDate?: Date;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class CreateBillDto {
  @IsUUID() supplierId: string;
  @IsString() @MaxLength(60) billNumber: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) subtotal: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) taxPercent?: number;
  @Type(() => Date) @IsDate() dueDate: Date;
  @IsOptional() @Type(() => Date) @IsDate() billDate?: Date;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
}

export class CreateCustomerPaymentDto {
  @IsUUID() customerId: string;
  @IsOptional() @IsUUID() invoiceId?: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount: number;
  @IsEnum(PaymentMethod) method: PaymentMethod;
  @IsOptional() @IsString() @MaxLength(120) reference?: string;
  @IsOptional() @Type(() => Date) @IsDate() paidAt?: Date;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

export class CreateSupplierPaymentDto {
  @IsUUID() supplierId: string;
  @IsOptional() @IsUUID() billId?: string;
  @IsOptional() @IsUUID() tripId?: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount: number;
  @IsEnum(PaymentMethod) method: PaymentMethod;
  @IsOptional() @IsString() @MaxLength(120) reference?: string;
  @IsOptional() @Type(() => Date) @IsDate() paidAt?: Date;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

export class BillingQueryDto {
  @IsOptional() @IsEnum(InvoiceStatus) status?: InvoiceStatus;
  @IsOptional() @IsUUID() partyId?: string;
}
