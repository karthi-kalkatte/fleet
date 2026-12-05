import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '../generated/prisma/client.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { BidsService } from './bids.service.js';
import { ListBidsQueryDto } from './dto/list-bids-query.dto.js';
import { ReviewBidDto } from './dto/review-bid.dto.js';

@Controller('bids')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER)
export class BidsController {
  constructor(private readonly bidsService: BidsService) {}

  @Get()
  list(@Query() query: ListBidsQueryDto) {
    return this.bidsService.listAll(query.status);
  }

  @Patch(':id')
  review(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: { id: string },
    @Body() dto: ReviewBidDto,
  ) {
    return this.bidsService.review(id, actor.id, dto);
  }
}
