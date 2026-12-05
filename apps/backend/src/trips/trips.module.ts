import { Module } from '@nestjs/common';
import { TripsController } from './trips.controller.js';
import { VendorController } from '../vendor/vendor.controller.js';
import { VendorService } from '../vendor/vendor.service.js';
import { TripsService } from './trips.service.js';
import { TrackingGateway } from './tracking.gateway.js';
import { AuthModule } from '../auth/auth.module.js';
import { S3StorageService } from '../storage/s3-storage.service.js';

@Module({
  imports: [AuthModule],
  controllers: [TripsController, VendorController],
  providers: [TripsService, TrackingGateway, S3StorageService, VendorService],
})
export class TripsModule {}
