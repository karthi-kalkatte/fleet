import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { CreateTripChargeDto } from './dto/trip-charge.dto.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { FileInterceptor } from '@nestjs/platform-express';
import { CompleteTripDto } from './dto/complete-trip.dto.js';
import { StartTripDto } from './dto/start-trip.dto.js';
import { OdometerPhotoUploadDto } from './dto/odometer-photo-upload.dto.js';
import { CreateTripDto } from './dto/create-trip.dto.js';
import { SyncGpsDto } from './dto/sync-gps.dto.js';
import { CreateTripUpdateDto } from './dto/create-trip-update.dto.js';
import { TripUpdatePhotoUploadDto } from './dto/trip-update-photo-upload.dto.js';
import { UpdateTripRevenueDto } from './dto/update-trip-revenue.dto.js';
import { TripsService } from './trips.service.js';
import { ConfirmTripDocumentDto } from './dto/confirm-trip-document.dto.js';
import { CreateTripClaimDto, ReviewTripClaimDto } from './dto/trip-claim.dto.js';
import { UpdateTripLrDto } from './dto/update-trip-lr.dto.js';

interface AuthUser {
  id: string;
  role: import('../generated/prisma/client.js').UserRole;
}

@Controller('trips')
@UseGuards(JwtAuthGuard)
export class TripsController {
  constructor(private readonly tripsService: TripsService) {}

  @Post()
  create(@Body() dto: CreateTripDto, @CurrentUser() user: AuthUser) {
    return this.tripsService.create(dto, user);
  }

  @Get()
  findAll(@CurrentUser() user: AuthUser) {
    return this.tripsService.findAll(user);
  }

  @Get('live')
  getLiveTrips(@CurrentUser() user: AuthUser) {
    return this.tripsService.getLiveTrips(user);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.findOne(id, user);
  }

  @Post(':id/updates')
  createTripUpdate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateTripUpdateDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.createTripUpdate(id, dto, user);
  }

  @Post(':id/updates/photo/presign')
  createTripUpdatePhotoUploadUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TripUpdatePhotoUploadDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.createTripUpdatePhotoUploadUrl(
      id,
      dto.contentType,
      dto.sizeBytes,
      user,
    );
  }

  @Get(':id/updates/:updateId/photo')
  getTripUpdatePhotoUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('updateId', ParseUUIDPipe) updateId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.getTripUpdatePhotoUrl(id, updateId, user);
  }

  @Get(':id/updates')
  listTripUpdates(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.listTripUpdates(id, user);
  }

  @Post(':id/start')
  start(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StartTripDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.start(id, dto, user);
  }

  @Post(':id/odometer-photo/presign')
  createOdometerPhotoUploadUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OdometerPhotoUploadDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.createOdometerPhotoUploadUrl(id, dto, user);
  }

  @Get(':id/odometer-photo/:phase')
  getOdometerPhotoUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('phase') phase: string,
    @CurrentUser() user: AuthUser,
  ) {
    if (phase !== 'start' && phase !== 'end') {
      throw new BadRequestException('Invalid odometer photo phase');
    }
    return this.tripsService.getOdometerPhotoUrl(id, phase, user);
  }

  @Post(':id/complete')
  complete(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteTripDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.complete(id, dto, user);
  }

  @Patch(':id/approve')
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.approve(id, user);
  }

  @Patch(':id/revenue')
  updateActualRevenue(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTripRevenueDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.updateActualRevenue(
      id,
      dto.actualRevenue,
      user,
    );
  }

  @Post(':id/gps/sync')
  syncGps(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SyncGpsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.syncGps(id, dto, user);
  }

  @Get(':id/gps')
  getGps(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.getGps(id, user);
  }

  @Patch(':id/lr')
  updateLr(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTripLrDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.updateLr(id, dto, user);
  }

  @Post(':id/pod')
  @UseInterceptors(FileInterceptor('file'))
  uploadPod(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: { buffer: Buffer; mimetype: string; size: number } | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    if (!file) throw new BadRequestException('POD file is required');
    return this.tripsService.uploadPod(id, file, user);
  }

  @Get(':id/pod-url')
  getPodUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.getPodDownloadUrl(id, user);
  }

  @Post(':id/confirm')
  confirmDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmTripDocumentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.confirmDocument(id, dto, user);
  }

  @Get(':id/settlement')
  settlement(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.tripsService.getSettlement(id, user);
  }

  @Get(':id/ledger')
  ledger(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.tripsService.getLedger(id, user);
  }

  @Post(':id/charges')
  createCharge(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateTripChargeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.createCharge(id, dto, user);
  }

  @Get(':id/claims')
  claims(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.tripsService.listClaims(id, user);
  }

  @Patch(':id/claims/:claimId/review')
  reviewClaim(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('claimId', ParseUUIDPipe) claimId: string,
    @Body() dto: ReviewTripClaimDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tripsService.reviewClaim(id, claimId, dto, user);
  }
}
