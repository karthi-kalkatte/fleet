import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { VehicleDocumentsController } from './vehicle-documents.controller.js';
import { VehicleDocumentsService } from './vehicle-documents.service.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [VehicleDocumentsController],
  providers: [VehicleDocumentsService],
})
export class VehicleDocumentsModule {}
