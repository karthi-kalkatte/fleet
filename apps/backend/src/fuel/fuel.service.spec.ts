import {
  NotificationType,
  TripStatus,
  UserRole,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { S3StorageService } from '../storage/s3-storage.service.js';
import { CreateFuelEntryDto } from './dto/create-fuel-entry.dto.js';
import { FuelService } from './fuel.service.js';

describe('FuelService', () => {
  it('creates a reviewer notification in the fuel-entry transaction', async () => {
    const tx = {
      fuelEntry: {
        create: jest.fn().mockResolvedValue({ id: 'fuel-entry-id' }),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([{ id: 'manager-id' }]),
      },
      notification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const transaction = jest.fn(
      async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
    );
    const prisma = {
      trip: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'trip-id',
          tripNumber: 'FT-100',
          status: TripStatus.IN_PROGRESS,
          startOdometer: '100',
          endOdometer: null,
          driver: {
            id: 'driver-id',
            userId: 'driver-user-id',
            user: { name: 'Driver One', status: 'ACTIVE' },
          },
          vehicle: { id: 'vehicle-id', registrationNumber: 'KA-01-AA-1234' },
        }),
      },
      $transaction: transaction,
    } as unknown as PrismaService;
    const storage = {
      assertReceiptObject: jest.fn(),
    } as unknown as S3StorageService;
    const service = new FuelService(prisma, storage);
    const dto: CreateFuelEntryDto = {
      tripId: 'trip-id',
      volumeLiters: 20,
      unitPrice: 100,
      odometer: 120,
      isFullTank: false,
    };

    await service.create(dto, {
      id: 'driver-user-id',
      role: UserRole.DRIVER,
    });

    expect(tx.notification.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          userId: 'manager-id',
          type: NotificationType.FUEL_ENTRY_SUBMITTED,
          data: { fuelEntryId: 'fuel-entry-id', tripId: 'trip-id' },
        }),
      ],
    });
    expect(transaction).toHaveBeenCalled();
  });
});
