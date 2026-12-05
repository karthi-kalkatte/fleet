import {
  IsEnum,
  IsNumber,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { PayrollAdjustmentType } from '../../generated/prisma/client.js';

export class CreatePayrollAdjustmentDto {
  @IsUUID()
  driverId: string;

  @IsEnum(PayrollAdjustmentType)
  type: PayrollAdjustmentType;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @IsString()
  @MaxLength(500)
  description: string;
}
