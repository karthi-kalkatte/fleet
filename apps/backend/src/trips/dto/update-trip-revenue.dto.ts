import { IsNumber, Min } from 'class-validator';

export class UpdateTripRevenueDto {
  @IsNumber()
  @Min(0)
  actualRevenue: number;
}
