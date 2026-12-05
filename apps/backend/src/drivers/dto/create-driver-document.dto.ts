import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { DriverDocumentType } from '../../generated/prisma/client.js';

export class CreateDriverDocumentDto {
  @IsEnum(DriverDocumentType)
  type: DriverDocumentType;

  @IsString()
  @MaxLength(100)
  fileName: string;

  @IsString()
  contentType: string;

  @IsInt()
  @Min(1)
  @Max(10 * 1024 * 1024)
  sizeBytes: number;

  @IsString()
  storageKey: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}
