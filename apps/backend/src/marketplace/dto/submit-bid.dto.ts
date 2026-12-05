import { IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class SubmitBidDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) amount: number;
  @IsInt() @Min(1) @Max(100) quantity: number;
  @IsOptional() @IsString() @MaxLength(20) vehicleNumber?: string;
  @IsString() @MinLength(2) @MaxLength(120) availability: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
