import { IsEnum, IsOptional } from 'class-validator';
import { TripStatus, VehicleType } from '../../generated/prisma/client.js';

export class VendorTripsQueryDto {
  @IsOptional() @IsEnum(TripStatus) status?: TripStatus;
  @IsOptional() @IsEnum(VehicleType) vehicleType?: VehicleType;
}
