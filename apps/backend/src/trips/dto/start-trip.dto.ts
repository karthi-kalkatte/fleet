import {
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class StartTripDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  startOdometer: number;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  startOdometerPhotoKey?: string;
}
