import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateFuelEntryDto {
  @IsUUID()
  tripId: string;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(5000)
  volumeLiters: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  unitPrice: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  fuelStation?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  odometer?: number;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  receiptKey?: string;

  @IsBoolean()
  isFullTank: boolean;
}
