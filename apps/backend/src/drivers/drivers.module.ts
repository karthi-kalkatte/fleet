import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { S3StorageService } from '../storage/s3-storage.service.js';
import { DriversController } from './drivers.controller.js';
import { DriversService } from './drivers.service.js';

@Module({
  imports: [AuthModule],
  controllers: [DriversController],
  providers: [DriversService, S3StorageService],
  exports: [DriversService],
})
export class DriversModule {}
