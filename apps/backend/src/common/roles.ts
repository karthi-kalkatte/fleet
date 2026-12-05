import { UserRole } from '../generated/prisma/client.js';

/** Roles that run day-to-day operations. */
export const OPS_ROLES: UserRole[] = [UserRole.SUPER_ADMIN, UserRole.MANAGER];

/** Roles that can see and work with money. */
export const FINANCE_ROLES: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.MANAGER,
  UserRole.ACCOUNTANT,
];

export interface AuthUser {
  id: string;
  role: UserRole;
}
