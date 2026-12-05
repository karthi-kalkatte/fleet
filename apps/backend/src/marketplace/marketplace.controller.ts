import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { UserRole } from '../generated/prisma/client.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { OPS_ROLES, type AuthUser } from '../common/roles.js';
import { AwardBidDto } from './dto/award-bid.dto.js';
import { CreateRequirementDto } from './dto/create-requirement.dto.js';
import { SubmitBidDto } from './dto/submit-bid.dto.js';
import { MarketplaceService } from './marketplace.service.js';

@Controller('marketplace')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...OPS_ROLES)
export class MarketplaceAdminController {
  constructor(private readonly marketplace: MarketplaceService) {}

  @Get('requirements')
  list() {
    return this.marketplace.listRequirements();
  }

  @Post('requirements')
  create(@Body() dto: CreateRequirementDto, @CurrentUser() user: AuthUser) {
    return this.marketplace.createRequirement(dto, user);
  }

  @Get('requirements/:id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.marketplace.requirementDetail(id);
  }

  @Post('requirements/:id/award')
  award(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AwardBidDto, @CurrentUser() user: AuthUser) {
    return this.marketplace.award(id, dto, user);
  }

  @Post('requirements/:id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.marketplace.cancelRequirement(id, user);
  }
}

@Controller('vendor/marketplace')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.VENDOR)
export class MarketplaceVendorController {
  constructor(private readonly marketplace: MarketplaceService) {}

  @Get('requirements')
  open(@CurrentUser() user: AuthUser) {
    return this.marketplace.openRequirements(user);
  }

  @Post('requirements/:id/bids')
  bid(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SubmitBidDto, @CurrentUser() user: AuthUser) {
    return this.marketplace.submitBid(id, dto, user);
  }

  @Get('bids')
  bids(@CurrentUser() user: AuthUser) {
    return this.marketplace.myBids(user);
  }

  @Get('awards')
  awards(@CurrentUser() user: AuthUser) {
    return this.marketplace.myAwards(user);
  }
}
