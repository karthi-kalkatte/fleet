import { IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { LrDetailsDto } from './create-trip.dto.js';

export class UpdateTripLrDto {
  @IsOptional() @IsString() @MaxLength(50) lrNumber?: string;

  @IsOptional() @ValidateNested() @Type(() => LrDetailsDto)
  lrDetails?: LrDetailsDto;
}
