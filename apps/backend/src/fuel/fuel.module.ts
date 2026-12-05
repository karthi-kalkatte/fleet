import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { S3StorageService } from '../storage/s3-storage.service.js';
import { FuelController } from './fuel.controller.js';
import { FuelService } from './fuel.service.js';

@Module({
  imports: [AuthModule],
  controllers: [FuelController],
  providers: [FuelService, S3StorageService],
})
export class FuelModule {}
