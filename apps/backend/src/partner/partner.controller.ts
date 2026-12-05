import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '../generated/prisma/client.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { PartnerService } from './partner.service.js';
import { PartnerListQueryDto } from './dto/partner-list-query.dto.js';

@Controller('partner')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PARTNER)
export class PartnerController {
  constructor(private readonly partnerService: PartnerService) {}

  @Get('vehicles')
  vehicles(@Query() query: PartnerListQueryDto) {
    return this.partnerService.availableVehicles(query.locationId);
  }

  @Get('routes')
  routes(@Query() query: PartnerListQueryDto) {
    return this.partnerService.openRoutes(query.locationId);
  }
}
