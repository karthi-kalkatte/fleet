import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { BookingStatus } from '../../generated/prisma/client.js';

export class CreateBookingDto {
  @IsUUID() customerId: string;
  @IsString() @MaxLength(200) pickupLocation: string;
  @IsString() @MaxLength(200) dropLocation: string;
  @IsOptional() @IsString() @MaxLength(120) material?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) weightKg?: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) freightAmount: number;
  @Type(() => Date) @IsDate() scheduledStart: Date;
  @IsOptional() @Type(() => Date) @IsDate() scheduledEnd?: Date;
  @IsOptional() @IsUUID() vehicleId?: string;
  @IsOptional() @IsUUID() driverId?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class UpdateBookingDto extends PartialType(CreateBookingDto) {}

export class AssignBookingDto {
  @IsUUID() vehicleId: string;
  @IsUUID() driverId: string;
}

export class SetBookingStatusDto {
  @IsEnum(BookingStatus) status: BookingStatus;
}

export class BookingQueryDto {
  @IsOptional() @Type(() => Date) @IsDate() from?: Date;
  @IsOptional() @Type(() => Date) @IsDate() to?: Date;
  @IsOptional() @IsEnum(BookingStatus) status?: BookingStatus;
  @IsOptional() @IsUUID() customerId?: string;
}
