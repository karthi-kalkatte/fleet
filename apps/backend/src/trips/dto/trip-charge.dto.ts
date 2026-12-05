import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { AdditionalChargeType } from '../../generated/prisma/client.js';

export class CreateTripChargeDto {
  @IsEnum(AdditionalChargeType) type: AdditionalChargeType;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) amount: number;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsDateString() chargedOn?: string;
}
