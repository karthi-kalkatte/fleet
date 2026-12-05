import { VendorService } from '../vendor/vendor.service.js';
import { ForbiddenException } from '@nestjs/common';
import {
  NotificationType,
  TripStatus,
  TripUpdateType,
  UserRole,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { S3StorageService } from '../storage/s3-storage.service.js';
import { TripsService } from './trips.service.js';
import { TrackingGateway } from './tracking.gateway.js';

describe('TripsService trip updates', () => {
  const trip = {
    id: 'trip-id',
    tripNumber: 'FT-2026-0012',
    driverId: 'driver-id',
    status: TripStatus.IN_PROGRESS,
    driver: {
      userId: 'driver-user-id',
      user: { id: 'driver-user-id', name: 'Assigned Driver' },
    },
    vehicle: { registrationNumber: 'FLEET-001' },
  };
  const update = {
    ...trip,
    id: 'trip-update-id',
    type: TripUpdateType.WAITING_FOR_FUEL,
    description: 'Queue is approximately 30 minutes.',
  };

  let service: TripsService;
  let prisma: {
    trip: { findUnique: jest.Mock };
    tripUpdate: { create: jest.Mock };
    user: { findMany: jest.Mock };
    notification: { createMany: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    const tx = {
      tripUpdate: {
        create: jest.fn().mockResolvedValue(update),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([{ id: 'manager-user-id' }]),
      },
      notification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    prisma = {
      trip: { findUnique: jest.fn().mockResolvedValue(trip) },
      tripUpdate: tx.tripUpdate,
      user: tx.user,
      notification: tx.notification,
      $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) =>
        callback(tx),
      ),
    };
    service = new TripsService(
      prisma as unknown as PrismaService,
      {} as TrackingGateway,
      {} as S3StorageService,
      {} as VendorService,
    );
  });

  describe('TripsService actual trip revenue', () => {
    const completedTrip = { id: 'trip-id', status: TripStatus.COMPLETED };

    it('only allows managers to set estimated revenue when creating trips', async () => {
      const transaction = jest.fn();
      const prisma = {
        $transaction: transaction,
      } as unknown as PrismaService;
      const service = new TripsService(
        prisma,
        {} as TrackingGateway,
        {} as S3StorageService,
      {} as VendorService,
    );

      await expect(
        service.create(
          {
            driverId: 'driver-id',
            vehicleId: 'vehicle-id',
            startLocation: 'Bengaluru',
            endLocation: 'Chennai',
            estimatedRevenue: 12000,
          },
          { id: 'driver-user-id', role: UserRole.DRIVER },
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(transaction).not.toHaveBeenCalled();
    });

    it('only allows managers to update actual revenue', async () => {
      const findUnique = jest.fn();
      const prisma = {
        trip: {
          findUnique,
          update: jest.fn(),
        },
      } as unknown as PrismaService;
      const service = new TripsService(
        prisma,
        {} as TrackingGateway,
        {} as S3StorageService,
      {} as VendorService,
    );

      await expect(
        service.updateActualRevenue('trip-id', 12000, {
          id: 'driver-user-id',
          role: UserRole.DRIVER,
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(findUnique).not.toHaveBeenCalled();
    });

    it('only records actual revenue after trip completion', async () => {
      const update = jest.fn();
      const prisma = {
        trip: {
          findUnique: jest.fn().mockResolvedValue({
            ...completedTrip,
            status: TripStatus.IN_PROGRESS,
          }),
          update,
        },
      } as unknown as PrismaService;
      const service = new TripsService(
        prisma,
        {} as TrackingGateway,
        {} as S3StorageService,
      {} as VendorService,
    );

      await expect(
        service.updateActualRevenue('trip-id', 12000, {
          id: 'manager-user-id',
          role: UserRole.MANAGER,
        }),
      ).rejects.toThrow(
        'Actual revenue can only be recorded for a completed trip',
      );
      expect(update).not.toHaveBeenCalled();
    });

    it('stores the manager-entered actual revenue', async () => {
      const update = jest.fn().mockResolvedValue({
        ...completedTrip,
        actualRevenue: 12000,
      });
      const prisma = {
        trip: {
          findUnique: jest.fn().mockResolvedValue(completedTrip),
          update,
        },
      } as unknown as PrismaService;
      const service = new TripsService(
        prisma,
        {} as TrackingGateway,
        {} as S3StorageService,
      {} as VendorService,
    );

      await expect(
        service.updateActualRevenue('trip-id', 12000, {
          id: 'manager-user-id',
          role: UserRole.MANAGER,
        }),
      ).resolves.toMatchObject({ actualRevenue: 12000 });
      expect(update).toHaveBeenCalledWith({
        where: { id: 'trip-id' },
        data: { actualRevenue: 12000 },
      });
    });
  });

  it('persists the report and creates manager notifications referencing the event', async () => {
    await service.createTripUpdate(
      'trip-id',
      {
        type: TripUpdateType.WAITING_FOR_FUEL,
        description: '  Queue is approximately 30 minutes.  ',
      },
      { id: 'driver-user-id', role: UserRole.DRIVER },
    );

    expect(prisma.tripUpdate.create).toHaveBeenCalledWith({
      data: {
        tripId: 'trip-id',
        driverId: 'driver-id',
        type: TripUpdateType.WAITING_FOR_FUEL,
        description: 'Queue is approximately 30 minutes.',
      },
    });
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [
        {
          userId: 'manager-user-id',
          title: 'Waiting for fuel',
          body: 'FT-2026-0012: Assigned Driver · FLEET-001 — Queue is approximately 30 minutes.',
          type: NotificationType.TRIP_UPDATE,
          data: { tripId: 'trip-id', tripUpdateId: 'trip-update-id' },
        },
      ],
    });
  });

  it('does not allow managers to submit a driver trip update', async () => {
    await expect(
      service.createTripUpdate(
        'trip-id',
        {
          type: TripUpdateType.TRIP_DELAYED,
          description: 'Traffic delay',
        },
        { id: 'manager-user-id', role: UserRole.MANAGER },
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.trip.findUnique).not.toHaveBeenCalled();
  });
});
