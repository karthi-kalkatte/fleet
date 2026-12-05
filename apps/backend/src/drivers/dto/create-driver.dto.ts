import {
  IsDateString,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateDriverDto {
  @IsString()
  @MaxLength(100)
  name: string;

  @Matches(/^[6-9]\d{9}$/)
  phone: string;

  @IsString()
  @MaxLength(50)
  employeeCode: string;

  @IsString()
  @MaxLength(50)
  licenseNumber: string;

  @IsDateString()
  licenseExpiry: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  emergencyContact?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;
}
