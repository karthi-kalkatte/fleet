import { IsEnum, IsOptional } from 'class-validator';
import { UserStatus } from '../../generated/prisma/client.js';
import { MANAGEABLE_ROLES } from './create-user.dto.js';

export class UpdateUserDto {
  @IsOptional()
  @IsEnum(MANAGEABLE_ROLES, { message: 'Role must be MANAGER, ACCOUNTANT or PARTNER' })
  role?: (typeof MANAGEABLE_ROLES)[number];

  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;
}
