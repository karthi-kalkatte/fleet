import { ForbiddenException } from '@nestjs/common';
import {
  DriverStatus,
  ExpenseStatus,
  FuelEntryStatus,
  TripStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReportsService } from './reports.service.js';

describe('ReportsService driver summary', () => {
  it('aggregates only the requesting driver’s completed-trip metrics', async () => {
    const tripAggregate = jest.fn().mockResolvedValue({
      _count: { _all: 2 },
      _sum: { totalDistanceKm: '520.5' },
    });
    const tripFindMany = jest.fn().mockResolvedValue([
      {
        id: 'trip-1',
        tripNumber: 'FT-001',
        totalDistanceKm: '200',
        completedAt: new Date('2026-01-01T10:00:00Z'),
        createdAt: new Date('2026-01-01T08:00:00Z'),
      },
      {
        id: 'trip-2',
        tripNumber: 'FT-002',
        totalDistanceKm: '100',
        completedAt: new Date('2026-02-01T10:00:00Z'),
        createdAt: new Date('2026-02-01T08:00:00Z'),
      },
    ]);
    const expenseAggregate = jest.fn().mockResolvedValue({
      _sum: { amount: '300' },
    });
    const fuelGroupBy = jest.fn().mockResolvedValue([
      {
        tripId: 'trip-1',
        _sum: { totalCost: '150', volumeLiters: '50' },
      },
      {
        tripId: 'trip-2',
        _sum: { totalCost: '60', volumeLiters: '30' },
      },
    ]);
    const prisma = {
      driverProfile: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'driver-id',
          status: DriverStatus.ACTIVE,
        }),
      },
      trip: { aggregate: tripAggregate, findMany: tripFindMany },
      expense: { aggregate: expenseAggregate },
      fuelEntry: { groupBy: fuelGroupBy },
    } as unknown as PrismaService;
    const service = new ReportsService(prisma);

    await expect(service.getDriverSummary('driver-user-id')).resolves.toEqual({
      completedTrips: 2,
      distanceKm: 520.5,
      approvedExpensePerTrip: 150,
      fuelPurchaseCostPerKm: 0.7,
      fuelEfficiencyKmPerLiter: 3.75,
      latestFuelTrip: {
        tripNumber: 'FT-002',
        distanceKm: 100,
        fuelLiters: 30,
        kmPerLiter: 3.33,
      },
    });
    expect(tripAggregate).toHaveBeenCalledWith({
      where: { driverId: 'driver-id', status: TripStatus.COMPLETED },
      _count: { _all: true },
      _sum: { totalDistanceKm: true },
    });
    expect(expenseAggregate).toHaveBeenCalledWith({
      where: {
        submittedById: 'driver-user-id',
        status: ExpenseStatus.APPROVED,
        trip: { driverId: 'driver-id', status: TripStatus.COMPLETED },
      },
      _sum: { amount: true },
    });
    expect(fuelGroupBy).toHaveBeenCalledWith({
      by: ['tripId'],
      where: {
        driverId: 'driver-id',
        submittedById: 'driver-user-id',
        status: FuelEntryStatus.APPROVED,
        trip: { driverId: 'driver-id', status: TripStatus.COMPLETED },
      },
      _sum: { totalCost: true, volumeLiters: true },
    });
    expect(tripFindMany).toHaveBeenCalledWith({
      where: { id: { in: ['trip-1', 'trip-2'] } },
      select: {
        id: true,
        tripNumber: true,
        totalDistanceKm: true,
        completedAt: true,
        createdAt: true,
      },
    });
  });

  it('rejects users without an active driver profile', async () => {
    const prisma = {
      driverProfile: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'driver-id',
          status: DriverStatus.SUSPENDED,
        }),
      },
    } as unknown as PrismaService;
    const service = new ReportsService(prisma);

    await expect(
      service.getDriverSummary('driver-user-id'),
    ).rejects.toThrow(ForbiddenException);
  });
});
