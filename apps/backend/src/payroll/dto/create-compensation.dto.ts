import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsUUID,
  Matches,
  Min,
} from 'class-validator';
import {
  CompensationBasis,
  DailyWageMethod,
} from '../../generated/prisma/client.js';

export class CreateCompensationDto {
  @IsUUID()
  driverId: string;

  @IsEnum(CompensationBasis)
  basis: CompensationBasis;

  @IsOptional()
  @IsEnum(DailyWageMethod)
  dailyWageMethod?: DailyWageMethod;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @IsOptional()
  @Matches(/^[A-Z]{3}$/)
  currency?: string;

  @IsDateString()
  effectiveFrom: string;
}
