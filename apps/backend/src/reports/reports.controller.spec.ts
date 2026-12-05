import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '../generated/prisma/client.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { ReportsController } from './reports.controller.js';

describe('ReportsController role access', () => {
  const guard = new RolesGuard(new Reflector());

  function canAccess(
    handler: 'getSummary' | 'getDriverSummary',
    role: UserRole,
  ) {
    const context = {
      getHandler: () => ReportsController.prototype[handler],
      getClass: () => ReportsController,
      switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }),
    } as unknown as ExecutionContext;
    return guard.canActivate(context);
  }

  it('allows drivers only on their performance summary route', () => {
    expect(canAccess('getDriverSummary', UserRole.DRIVER)).toBe(true);
    expect(canAccess('getDriverSummary', UserRole.ACCOUNTANT)).toBe(false);
  });

  it('keeps the fleet summary restricted to admin roles', () => {
    expect(canAccess('getSummary', UserRole.ACCOUNTANT)).toBe(true);
    expect(canAccess('getSummary', UserRole.DRIVER)).toBe(false);
  });
});
