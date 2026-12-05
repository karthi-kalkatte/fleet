import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { FINANCE_ROLES, OPS_ROLES } from '../common/roles.js';
import { SuppliersService } from './suppliers.service.js';
import { CreateSupplierDto, UpdateSupplierDto } from './dto/supplier.dto.js';
import { CreateSupplierPortalUserDto } from './dto/supplier-portal-user.dto.js';

@Controller('suppliers')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  @Roles(...FINANCE_ROLES)
  findAll() {
    return this.suppliers.findAll();
  }

  @Get(':id')
  @Roles(...FINANCE_ROLES)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.suppliers.findOne(id);
  }

  @Post()
  @Roles(...OPS_ROLES)
  create(@Body() dto: CreateSupplierDto) {
    return this.suppliers.create(dto);
  }

  @Patch(':id')
  @Roles(...OPS_ROLES)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSupplierDto) {
    return this.suppliers.update(id, dto);
  }

  @Post(':id/portal-user')
  @Roles(...OPS_ROLES)
  createPortalUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateSupplierPortalUserDto,
  ) {
    return this.suppliers.createPortalUser(id, dto);
  }
}
