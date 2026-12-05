import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { VehicleDocumentType } from '../../generated/prisma/client.js';

export class CreateVehicleDocumentDto {
  @IsUUID() vehicleId: string;
  @IsEnum(VehicleDocumentType) type: VehicleDocumentType;
  @IsOptional() @IsString() @MaxLength(80) documentNumber?: string;
  @IsOptional() @Type(() => Date) @IsDate() issueDate?: Date;
  @Type(() => Date) @IsDate() expiryDate: Date;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

export class UpdateVehicleDocumentDto extends PartialType(CreateVehicleDocumentDto) {}
