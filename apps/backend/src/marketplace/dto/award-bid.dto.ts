import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class AwardBidDto {
  @IsUUID() bidId: string;
  @IsOptional() @IsString() @MaxLength(20) vehicleNumber?: string;
  @IsOptional() @IsString() @MaxLength(80) driverName?: string;
  @IsOptional() @IsString() @MaxLength(20) driverPhone?: string;
}
