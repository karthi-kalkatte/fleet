import {
  IsDateString,
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateLeaveRequestDto {
  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  @IsString()
  @MinLength(2)
  @MaxLength(500)
  reason: string;

  @IsInt()
  @Min(-840)
  @Max(840)
  timezoneOffsetMinutes: number;
}
