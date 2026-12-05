import { NotFoundException } from '@nestjs/common';
import { UserRole } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from './notifications.service.js';

describe('NotificationsService', () => {
  const user = { id: 'user-id', role: UserRole.ACCOUNTANT };

  afterEach(() => {
    jest.useRealTimers();
  });

  it('only lists notifications and unread count for the signed-in user', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: 'notification-id' }]);
    const count = jest.fn().mockResolvedValue(1);
    const prisma = {
      notification: {
        findMany,
        count,
      },
    } as unknown as PrismaService;
    const service = new NotificationsService(prisma);

    await expect(service.listMine(user)).resolves.toMatchObject({
      notifications: [{ id: 'notification-id' }],
      unreadCount: 1,
      alerts: [],
    });
    expect(findMany).toHaveBeenCalledWith({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    expect(count).toHaveBeenCalledWith({
      where: { userId: user.id, readAt: null },
    });
  });

  it('does not reveal a notification owned by another user', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const prisma = {
      notification: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        findFirst,
      },
    } as unknown as PrismaService;
    const service = new NotificationsService(prisma);

    await expect(service.markRead('notification-id', user)).rejects.toThrow(
      NotFoundException,
    );
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'notification-id', userId: user.id },
    });
  });

  it('returns an already-read notification owned by the user', async () => {
    const existing = { id: 'notification-id', readAt: new Date() };
    const findFirst = jest.fn().mockResolvedValue(existing);
    const prisma = {
      notification: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        findFirst,
      },
    } as unknown as PrismaService;
    const service = new NotificationsService(prisma);

    await expect(service.markRead('notification-id', user)).resolves.toBe(
      existing,
    );
  });

  it('only alerts on missed GPS after a trip has been active for five minutes', async () => {
    const now = new Date('2026-11-28T08:54:00.000Z');
    jest.useFakeTimers().setSystemTime(now);
    const recentTrip = {
      id: 'recent-trip',
      tripNumber: 'FT-RECENT',
      startedAt: new Date(now.getTime() - 4 * 60 * 1000),
      driver: { user: { name: 'Recent Driver' } },
      gpsLocations: [],
    };
    const staleTrip = {
      id: 'stale-trip',
      tripNumber: 'FT-STALE',
      startedAt: new Date(now.getTime() - 6 * 60 * 1000),
      driver: { user: { name: 'Stale Driver' } },
      gpsLocations: [],
    };
    const prisma = {
      notification: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      driverProfile: { findMany: jest.fn().mockResolvedValue([]) },
      maintenanceRecord: { findMany: jest.fn().mockResolvedValue([]) },
      trip: { findMany: jest.fn().mockResolvedValue([recentTrip, staleTrip]) },
    } as unknown as PrismaService;
    const service = new NotificationsService(prisma);

    await expect(
      service.listMine({ id: 'manager-id', role: UserRole.MANAGER }),
    ).resolves.toMatchObject({
      alerts: [
        {
          id: 'gps:stale-trip',
          title: 'GPS updates missed',
        },
      ],
    });
  });
});
