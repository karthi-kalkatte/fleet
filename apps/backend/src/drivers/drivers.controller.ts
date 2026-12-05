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
import { UserRole } from '../generated/prisma/client.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { CreateDriverDto } from './dto/create-driver.dto.js';
import { UpdateDriverDto } from './dto/update-driver.dto.js';
import { CreateDriverDocumentUploadDto } from './dto/create-driver-document-upload.dto.js';
import { CreateDriverDocumentDto } from './dto/create-driver-document.dto.js';
import { CreateProfileChangeRequestDto } from './dto/create-profile-change-request.dto.js';
import {
  ReviewDriverDocumentDto,
  ReviewProfileChangeRequestDto,
} from './dto/review-driver-request.dto.js';
import { DriversService } from './drivers.service.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

@Controller('drivers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.MANAGER)
export class DriversController {
  constructor(private readonly driversService: DriversService) {}

  @Get('me')
  @Roles(UserRole.DRIVER)
  getMyProfile(@CurrentUser() user: AuthUser) {
    return this.driversService.getMyProfile(user.id);
  }

  @Post('me/documents/upload-url')
  @Roles(UserRole.DRIVER)
  createMyDocumentUploadUrl(
    @Body() dto: CreateDriverDocumentUploadDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.driversService.createMyDocumentUploadUrl(user.id, dto);
  }

  @Post('me/documents')
  @Roles(UserRole.DRIVER)
  createMyDocument(
    @Body() dto: CreateDriverDocumentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.driversService.createMyDocument(user.id, dto);
  }

  @Post('me/profile-change-requests')
  @Roles(UserRole.DRIVER)
  createMyProfileChangeRequest(
    @Body() dto: CreateProfileChangeRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.driversService.createMyProfileChangeRequest(user.id, dto);
  }

  @Get('me/documents/:documentId/download-url')
  @Roles(UserRole.DRIVER)
  getMyDriverDocumentDownloadUrl(
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.driversService.getMyDriverDocumentDownloadUrl(
      documentId,
      user.id,
    );
  }

  @Get('documents/:documentId/download-url')
  getDriverDocumentDownloadUrl(
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ) {
    return this.driversService.getDriverDocumentDownloadUrl(documentId);
  }

  @Patch('documents/:documentId/review')
  reviewDriverDocument(
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Body() dto: ReviewDriverDocumentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.driversService.reviewDriverDocument(
      documentId,
      dto.status,
      dto.rejectionReason,
      user.id,
    );
  }

  @Get(':id/documents')
  findDriverDocuments(@Param('id', ParseUUIDPipe) id: string) {
    return this.driversService.findDriverDocuments(id);
  }

  @Get(':id/profile-change-requests')
  findProfileChangeRequests(@Param('id', ParseUUIDPipe) id: string) {
    return this.driversService.findProfileChangeRequests(id);
  }

  @Patch(':driverId/profile-change-requests/:requestId/review')
  reviewProfileChangeRequest(
    @Param('driverId', ParseUUIDPipe) driverId: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() dto: ReviewProfileChangeRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.driversService.reviewProfileChangeRequest(
      driverId,
      requestId,
      dto.status,
      dto.reviewNote,
      user.id,
    );
  }

  @Post()
  create(@Body() dto: CreateDriverDto) {
    return this.driversService.create(dto);
  }

  @Get()
  findAll() {
    return this.driversService.findAll();
  }

  @Get(':id/overview')
  getOverview(@Param('id', ParseUUIDPipe) id: string) {
    return this.driversService.getOverview(id);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.driversService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDriverDto) {
    return this.driversService.update(id, dto);
  }
}
