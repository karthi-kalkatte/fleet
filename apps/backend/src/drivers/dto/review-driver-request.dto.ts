import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import {
  DriverDocumentStatus,
  ProfileChangeRequestStatus,
} from '../../generated/prisma/client.js';

export class ReviewDriverDocumentDto {
  @IsEnum(DriverDocumentStatus)
  status: DriverDocumentStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  rejectionReason?: string;
}

export class ReviewProfileChangeRequestDto {
  @IsEnum(ProfileChangeRequestStatus)
  status: ProfileChangeRequestStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reviewNote?: string;
}
