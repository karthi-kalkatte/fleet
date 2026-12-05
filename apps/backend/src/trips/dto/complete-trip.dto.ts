import {
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CompleteTripDto {
  @IsNumber()
  @Min(0)
  endOdometer: number;


  @IsOptional()
  @IsString()
  @MaxLength(512)
  endOdometerPhotoKey?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  endLatitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  endLongitude?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
