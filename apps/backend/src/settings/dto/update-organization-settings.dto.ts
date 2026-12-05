import { IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class UpdateOrganizationSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  tagline?: string | null;

  /** Accepted for compatibility with the admin form; the logo is managed by POST /settings/organization/logo. */
  @IsOptional()
  @IsString()
  logoUrl?: string | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(999.99)
  targetFuelEfficiency?: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  targetMileageLabel?: string;
}
