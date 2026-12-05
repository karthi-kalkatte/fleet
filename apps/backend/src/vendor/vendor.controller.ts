import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserRole } from '../generated/prisma/client.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CreateTripClaimDto } from '../trips/dto/trip-claim.dto.js';
import { UpdateTripLrDto } from '../trips/dto/update-trip-lr.dto.js';
import { TripsService } from '../trips/trips.service.js';
import { VendorTripsQueryDto } from './dto/vendor-trips-query.dto.js';
import { VendorService } from './vendor.service.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

@Controller('vendor')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.VENDOR)
export class VendorController {
  constructor(
    private readonly trips: TripsService,
    private readonly vendor: VendorService,
  ) {}

  @Get('summary')
  summary(@CurrentUser() user: AuthUser) {
    return this.vendor.summary(user);
  }

  @Get('profile')
  profile(@CurrentUser() user: AuthUser) {
    return this.vendor.profile(user);
  }

  @Get('payments')
  payments(@CurrentUser() user: AuthUser) {
    return this.vendor.payments(user);
  }

  @Get('trips')
  list(@Query() query: VendorTripsQueryDto, @CurrentUser() user: AuthUser) {
    return this.vendor.listTrips(user, query);
  }

  @Get('trips/:id')
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.trips.getPartyTrip(id, user);
  }

  @Patch('trips/:id/lr')
  updateLr(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTripLrDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.trips.updateLr(id, dto, user);
  }

  @Post('trips/:id/pod')
  @UseInterceptors(FileInterceptor('file'))
  uploadPod(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: { buffer: Buffer; mimetype: string; size: number } | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    if (!file) throw new BadRequestException('POD file is required');
    return this.trips.uploadPod(id, file, user);
  }

  @Get('trips/:id/pod-url')
  getPodUrl(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.trips.getPodDownloadUrl(id, user);
  }

  @Get('trips/:id/settlement')
  settlement(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.trips.getSettlement(id, user);
  }

  @Get('trips/:id/ledger')
  ledger(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.trips.getLedger(id, user);
  }

  @Get('trips/:id/claims')
  claims(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.trips.listClaims(id, user);
  }

  @Post('trips/:id/claims')
  createClaim(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateTripClaimDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.trips.createClaim(id, dto, user);
  }
}
