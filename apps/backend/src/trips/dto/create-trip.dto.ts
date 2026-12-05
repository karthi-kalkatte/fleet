import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { VehicleType } from '../../generated/prisma/client.js';

export enum ModeOfPayment {
  TBB = 'TBB',
  PAID = 'PAID',
  TO_PAY = 'TO_PAY',
  COD = 'COD',
}

export class LrCommodityDto {
  @IsString() @MaxLength(300) description: string;
  @IsOptional() @IsString() @MaxLength(200) shipmentValue?: string;
  @IsOptional() @IsString() @MaxLength(100) quantity?: string;
  @IsOptional() @IsString() @MaxLength(100) packageType?: string;
}

export class LrPartyDto {
  @IsString() @MaxLength(200) name: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsString() @MaxLength(20) gst?: string;
  @IsOptional() @IsString() @MaxLength(30) contact?: string;
}

export class LrDetailsDto {
  @IsOptional() @IsString() @MaxLength(50) docketNumber?: string;
  @IsOptional() @IsDateString() shipmentDate?: string;
  @IsOptional() @IsString() @MaxLength(20) vehicleNumber?: string;
  @IsOptional() @IsString() @MaxLength(50) modeOfShipment?: string;
  @IsOptional() @IsString() @MaxLength(100) fleetType?: string;
  @IsOptional() @IsString() @MaxLength(200) origin?: string;
  @IsOptional() @IsString() @MaxLength(200) destination?: string;

  @IsOptional() @ValidateNested() @Type(() => LrPartyDto)
  consignee?: LrPartyDto;

  @IsOptional() @ValidateNested() @Type(() => LrPartyDto)
  consignor?: LrPartyDto;

  @IsOptional() @IsEnum(ModeOfPayment) modeOfPayment?: ModeOfPayment;
  @IsOptional() @IsString() @MaxLength(100) invoiceNo?: string;
  @IsOptional() @IsDateString() invoiceDate?: string;
  @IsOptional() @IsString() @MaxLength(50) grossWeight?: string;

  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => LrCommodityDto)
  commodities?: LrCommodityDto[];

  @IsOptional() @IsString() @MaxLength(100) bankName?: string;
  @IsOptional() @IsString() @MaxLength(50) bankAccount?: string;
  @IsOptional() @IsString() @MaxLength(20) bankIfsc?: string;
  @IsOptional() @IsString() @MaxLength(500) termsAndConditions?: string;
}

export class CreateTripDto {
  @IsOptional() @IsUUID() driverId?: string;
  @IsUUID() vehicleId: string;

  @IsString() @MaxLength(200) startLocation: string;
  @IsString() @MaxLength(200) endLocation: string;

  @IsOptional() @IsNumber() @Min(-90) startLatitude?: number;
  @IsOptional() @IsNumber() @Min(-180) startLongitude?: number;

  @IsOptional() @IsUUID() vendorId?: string;
  @IsOptional() @IsDateString() scheduledDate?: string;
  @IsOptional() @IsEnum(VehicleType) vehicleType?: VehicleType;

  @IsOptional() @IsNumber() @Min(0) freightCharges?: number;
  @IsOptional() @IsNumber() @Min(0) loadingCharges?: number;
  @IsOptional() @IsNumber() @Min(0) unloadingCharges?: number;

  @IsOptional() @IsString() @MaxLength(50) lrNumber?: string;

  @IsOptional() @ValidateNested() @Type(() => LrDetailsDto)
  lrDetails?: LrDetailsDto;

  @IsOptional() @IsNumber() @Min(0) estimatedRevenue?: number;

  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}
