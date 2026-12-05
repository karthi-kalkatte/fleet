import { Module } from '@nestjs/common';
import { BidsController } from './bids.controller.js';
import { BidsService } from './bids.service.js';
import { PartnerBidsController } from './partner-bids.controller.js';

@Module({
  controllers: [BidsController, PartnerBidsController],
  providers: [BidsService],
})
export class BidsModule {}
