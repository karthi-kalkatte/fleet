import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { BidStatus } from '../../generated/prisma/client.js';

export class ReviewBidDto {
  @IsIn([BidStatus.ACCEPTED, BidStatus.REJECTED])
  status!: typeof BidStatus.ACCEPTED | typeof BidStatus.REJECTED;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  rejectionNote?: string;
}
