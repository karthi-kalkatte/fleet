import { IsDateString, IsInt, IsNumber, IsOptional, IsString, Matches, MaxLength, Max, Min, MinLength } from 'class-validator';

export class CreateRequirementDto {
  @IsString() @MinLength(2) @MaxLength(120) fromLocation: string;
  @IsString() @MinLength(2) @MaxLength(120) toLocation: string;
  @IsString() @MinLength(2) @MaxLength(60) vehicleType: string;
  @IsString() @MinLength(1) @MaxLength(30) capacity: string;
  @IsDateString() loadingDate: string;
  @Matches(/^\d{2}:\d{2}$/) reportingTime: string;
  @IsInt() @Min(1) @Max(100) quantity: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) expectedFreight?: number;
  @IsOptional() @IsString() @MaxLength(1000) instructions?: string;
  @IsOptional() @IsString() @MaxLength(60) reference?: string;
}
