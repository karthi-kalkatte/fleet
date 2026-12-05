import { ConflictException } from '@nestjs/common';
import {
  AttendanceStatus,
  DriverStatus,
  NotificationType,
  UserRole,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AttendanceService } from './attendance.service.js';

describe('AttendanceService', () => {
  const user = { id: 'driver-user-id', role: UserRole.DRIVER };
  const driver = { id: 'driver-id', status: DriverStatus.ACTIVE };

  afterEach(() => {
    jest.useRealTimers();
  });

  function createService({
    openAttendance = null,
    currentAttendance = null,
    checkOutUpdateCount = 1,
  }: {
    openAttendance?: Record<string, unknown> | null;
    currentAttendance?: Record<string, unknown> | null;
    checkOutUpdateCount?: number;
  } = {}) {
    const tx = {
      driverAttendance: {
        findUnique: jest.fn().mockResolvedValue(currentAttendance),
        create: jest
          .fn()
          .mockImplementation(({ data }) =>
            Promise.resolve({ id: 'attendance-id', ...data }),
          ),
        updateMany: jest.fn().mockResolvedValue({ count: checkOutUpdateCount }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: 'attendance-id',
          checkOutAt: new Date(),
        }),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const transaction = jest.fn(
      async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    );
    const prisma = {
      driverProfile: { findUnique: jest.fn().mockResolvedValue(driver) },
      payrollPeriod: { findUnique: jest.fn().mockResolvedValue(null) },
      leaveRequest: { findFirst: jest.fn().mockResolvedValue(null) },
      driverAttendance: {
        findFirst: jest.fn().mockResolvedValue(openAttendance),
      },
      $transaction: transaction,
    } as unknown as PrismaService;
    return { service: new AttendanceService(prisma), transaction, tx };
  }

  it('records check-in using the driver local calendar date as pending review', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-27T21:15:00.000Z'));
    const { service, tx } = createService();

    await service.checkIn({ timezoneOffsetMinutes: 330 }, user);

    expect(tx.driverAttendance.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        driverId: driver.id,
        attendanceDate: new Date('2026-11-28T00:00:00.000Z'),
        status: AttendanceStatus.PENDING,
        checkInAt: new Date('2026-11-27T21:15:00.000Z'),
        markedById: user.id,
      }),
    });
    expect(tx.auditLog.create).toHaveBeenCalled();
  });

  it('does not allow a second shift while a prior check-in remains open', async () => {
    const { service, transaction, tx } = createService({
      openAttendance: { attendanceDate: new Date('2026-11-27T00:00:00Z') },
    });

    await expect(
      service.checkIn({ timezoneOffsetMinutes: 0 }, user),
    ).rejects.toThrow(ConflictException);
    expect(transaction).not.toHaveBeenCalled();
    expect(tx.driverAttendance.create).not.toHaveBeenCalled();
  });

  it('rejects a checkout if another request already finalized the shift', async () => {
    const currentAttendance = {
      id: 'attendance-id',
      attendanceDate: new Date('2026-11-28T00:00:00Z'),
      status: AttendanceStatus.PENDING,
      checkInAt: new Date('2026-11-28T08:00:00Z'),
      checkOutAt: null,
    };
    const { service, tx } = createService({
      openAttendance: currentAttendance,
      checkOutUpdateCount: 0,
    });

    await expect(service.checkOut(user)).rejects.toThrow(ConflictException);
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('notifies active managers when a driver submits leave', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-28T08:54:00.000Z'));
    const request = { id: 'leave-request-id' };
    const tx = {
      driverAttendance: { findFirst: jest.fn().mockResolvedValue(null) },
      leaveRequest: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(request),
      },
      user: { findMany: jest.fn().mockResolvedValue([{ id: 'manager-id' }]) },
      notification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      driverProfile: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'driver-id',
          status: DriverStatus.ACTIVE,
          user: { name: 'Driver One' },
        }),
      },
      $transaction: jest.fn(
        async (callback: (client: typeof tx) => Promise<unknown>) =>
          callback(tx),
      ),
    } as unknown as PrismaService;
    const service = new AttendanceService(prisma);

    await service.createLeaveRequest(
      {
        startDate: '2026-11-29',
        endDate: '2026-11-29',
        reason: 'Personal leave',
        timezoneOffsetMinutes: 0,
      },
      user,
    );

    expect(tx.notification.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          userId: 'manager-id',
          type: NotificationType.LEAVE_REQUESTED,
          data: { leaveRequestId: request.id },
        }),
      ],
    });
  });
});
