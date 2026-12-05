import { IsEnum, IsOptional } from 'class-validator';
import { BidStatus } from '../../generated/prisma/client.js';

export class ListBidsQueryDto {
  @IsOptional()
  @IsEnum(BidStatus)
  status?: BidStatus;
}
