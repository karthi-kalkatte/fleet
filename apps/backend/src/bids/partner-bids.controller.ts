import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { UserRole } from '../generated/prisma/client.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { BidsService } from './bids.service.js';
import { CreateBidDto } from './dto/create-bid.dto.js';

@Controller('partner/bids')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PARTNER)
export class PartnerBidsController {
  constructor(private readonly bidsService: BidsService) {}

  @Get()
  mine(@CurrentUser() partner: { id: string }) {
    return this.bidsService.listForPartner(partner.id);
  }

  @Post()
  place(@CurrentUser() partner: { id: string }, @Body() dto: CreateBidDto) {
    return this.bidsService.place(partner.id, dto);
  }
}
