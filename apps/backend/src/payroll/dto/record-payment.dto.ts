import { IsEnum, IsNumber, IsString, MaxLength, Min } from 'class-validator';
import { PaymentMethod } from '../../generated/prisma/client.js';

export class RecordPaymentDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @IsString()
  @MaxLength(100)
  reference: string;

  @IsString()
  @MaxLength(100)
  idempotencyKey: string;
}

export class RecordAdvanceRepaymentDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @IsString()
  @MaxLength(100)
  reference: string;
}
