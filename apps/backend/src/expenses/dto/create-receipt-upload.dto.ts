import {
  IsInt,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class CreateReceiptUploadDto {
  @IsUUID()
  tripId: string;

  @IsString()
  contentType: string;

  @IsInt()
  @Min(1)
  @Max(10 * 1024 * 1024)
  sizeBytes: number;
}
