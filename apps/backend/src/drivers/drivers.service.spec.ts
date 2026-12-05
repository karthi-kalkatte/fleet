import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { DriverStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { S3StorageService } from '../storage/s3-storage.service.js';
import { DriversService } from './drivers.service.js';

describe('DriversService profile change requests', () => {
  let service: DriversService;
  let prisma: {
    driverProfile: { findUnique: jest.Mock };
    driverProfileChangeRequest: { create: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      driverProfile: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'driver-profile-id',
          status: DriverStatus.ACTIVE,
        }),
      },
      driverProfileChangeRequest: {
        create: jest.fn().mockResolvedValue({ id: 'change-request-id' }),
      },
    };
    service = new DriversService(
      prisma as unknown as PrismaService,
      {} as S3StorageService,
    );
  });

  it('stores the driver identity and trimmed requested changes', async () => {
    await service.createMyProfileChangeRequest('user-id', {
      name: '  Sam Driver  ',
      address: '  12 Fleet Road  ',
    });

    expect(prisma.driverProfileChangeRequest.create).toHaveBeenCalledWith({
      data: {
        driverId: 'driver-profile-id',
        requestedChanges: {
          name: 'Sam Driver',
          address: '12 Fleet Road',
        },
      },
      select: {
        id: true,
        requestedChanges: true,
        status: true,
        createdAt: true,
      },
    });
  });

  it('stores licence number and expiry changes for admin review', async () => {
    await service.createMyProfileChangeRequest('user-id', {
      licenseNumber: 'KA0120200001234',
      licenseExpiry: '2030-12-31T00:00:00.000Z',
    });

    expect(prisma.driverProfileChangeRequest.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          driverId: 'driver-profile-id',
          requestedChanges: {
            licenseNumber: 'KA0120200001234',
            licenseExpiry: '2030-12-31T00:00:00.000Z',
          },
        },
      }),
    );
  });

  it('rejects empty requests without creating a record', async () => {
    await expect(
      service.createMyProfileChangeRequest('user-id', {}),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.driverProfileChangeRequest.create).not.toHaveBeenCalled();
  });

  it('requires an active driver profile', async () => {
    prisma.driverProfile.findUnique.mockResolvedValue({
      id: 'driver-profile-id',
      status: DriverStatus.SUSPENDED,
    });

    await expect(
      service.createMyProfileChangeRequest('user-id', {
        address: 'New address',
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.driverProfileChangeRequest.create).not.toHaveBeenCalled();
  });
});
