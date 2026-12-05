import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { FINANCE_ROLES, OPS_ROLES } from '../common/roles.js';
import {
  CreateVehicleDocumentDto,
  UpdateVehicleDocumentDto,
} from './dto/vehicle-document.dto.js';
import { VehicleDocumentsService } from './vehicle-documents.service.js';

@Controller('vehicle-documents')
@UseGuards(JwtAuthGuard, RolesGuard)
export class VehicleDocumentsController {
  constructor(private readonly documents: VehicleDocumentsService) {}

  @Get()
  @Roles(...FINANCE_ROLES)
  findAll(@Query('vehicleId') vehicleId?: string) {
    return this.documents.findAll(vehicleId);
  }

  @Post()
  @Roles(...OPS_ROLES)
  create(@Body() dto: CreateVehicleDocumentDto) {
    return this.documents.create(dto);
  }

  @Patch(':id')
  @Roles(...OPS_ROLES)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateVehicleDocumentDto) {
    return this.documents.update(id, dto);
  }

  @Delete(':id')
  @Roles(...OPS_ROLES)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.documents.remove(id);
  }
}
