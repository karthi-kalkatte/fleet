import { IsEnum, IsIn, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { ClaimType } from '../../generated/prisma/client.js';

export class CreateTripClaimDto {
  @IsEnum(ClaimType) type: ClaimType;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) amount: number;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
}

export class ReviewTripClaimDto {
  @IsIn(['APPROVED', 'REJECTED']) status: 'APPROVED' | 'REJECTED';
  @IsOptional() @IsString() @MaxLength(500) reviewNote?: string;
}
