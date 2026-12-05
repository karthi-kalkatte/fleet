import {
  IsIn,
  IsInt,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class OdometerPhotoUploadDto {
  @IsIn(['start', 'end'])
  phase: 'start' | 'end';

  @IsString()
  contentType: string;

  @IsInt()
  @Min(1)
  @Max(10 * 1024 * 1024)
  sizeBytes: number;
}
