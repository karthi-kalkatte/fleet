import { IsEmail, IsEnum, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { UserRole } from '../../generated/prisma/client.js';

export const MANAGEABLE_ROLES = [UserRole.MANAGER, UserRole.ACCOUNTANT, UserRole.PARTNER] as const;

export class CreateUserDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsString()
  @Matches(/^[6-9]\d{9}$/, {
    message: 'Enter a valid 10-digit Indian mobile number',
  })
  phone!: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsEnum(MANAGEABLE_ROLES, { message: 'Role must be MANAGER, ACCOUNTANT or PARTNER' })
  role!: (typeof MANAGEABLE_ROLES)[number];
}
