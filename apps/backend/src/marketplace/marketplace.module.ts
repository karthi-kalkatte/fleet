import { Module } from '@nestjs/common';
import { MarketplaceAdminController, MarketplaceVendorController } from './marketplace.controller.js';
import { MarketplaceService } from './marketplace.service.js';

@Module({
  controllers: [MarketplaceAdminController, MarketplaceVendorController],
  providers: [MarketplaceService],
})
export class MarketplaceModule {}
