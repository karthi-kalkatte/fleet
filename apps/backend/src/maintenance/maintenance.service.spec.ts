import { ConflictException } from '@nestjs/common';
import {
  MaintenanceStatus,
  UserRole,
  VehicleStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MaintenanceService } from './maintenance.service.js';

describe('MaintenanceService', () => {
  const manager = { id: 'manager-id', role: UserRole.MANAGER };

  function createService({
    recordStatus = MaintenanceStatus.SCHEDULED,
    vehicleStatus = VehicleStatus.ACTIVE,
    currentOdometer = 100,
    activeTrip = null,
  }: {
    recordStatus?: MaintenanceStatus;
    vehicleStatus?: VehicleStatus;
    currentOdometer?: number;
    activeTrip?: Record<string, unknown> | null;
  } = {}) {
    const record = {
      id: 'maintenance-id',
      vehicleId: 'vehicle-id',
      status: recordStatus,
      vehicle: {
        id: 'vehicle-id',
        status: vehicleStatus,
        currentOdometer,
      },
    };
    const tx = {
      maintenanceRecord: {
        findUnique: jest.fn().mockResolvedValue(record),
        findFirst: jest.fn().mockResolvedValue(null),
        update: jest.fn().mockResolvedValue({
          ...record,
          status: MaintenanceStatus.IN_PROGRESS,
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn().mockResolvedValue(record),
        findUniqueOrThrow: jest.fn().mockResolvedValue(record),
      },
      trip: { findFirst: jest.fn().mockResolvedValue(activeTrip) },
      vehicle: { update: jest.fn().mockResolvedValue({}) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const transaction = jest.fn(
      async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    );
    const prisma = {
      maintenanceRecord: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(record),
      },
      vehicle: {
        findUnique: jest.fn().mockResolvedValue({ id: 'vehicle-id' }),
      },
      $transaction: transaction,
    } as unknown as PrismaService;
    return {
      service: new MaintenanceService(prisma),
      tx,
    };
  }

  it('prevents starting maintenance while a trip is assigned to the vehicle', async () => {
    const { service, tx } = createService({
      activeTrip: { id: 'trip-id' },
    });

    await expect(service.start('maintenance-id', manager)).rejects.toThrow(
      ConflictException,
    );
    expect(tx.maintenanceRecord.update).not.toHaveBeenCalled();
    expect(tx.vehicle.update).not.toHaveBeenCalled();
  });

  it('marks an active vehicle unavailable when maintenance starts', async () => {
    const { service, tx } = createService();

    await service.start('maintenance-id', manager);

    expect(tx.maintenanceRecord.update).toHaveBeenCalledWith({
      where: { id: 'maintenance-id' },
      data: { status: MaintenanceStatus.IN_PROGRESS },
    });
    expect(tx.vehicle.update).toHaveBeenCalledWith({
      where: { id: 'vehicle-id' },
      data: { status: VehicleStatus.MAINTENANCE },
    });
    expect(tx.auditLog.create).toHaveBeenCalled();
  });

  it('rejects a service odometer below the vehicle odometer', async () => {
    const { service, tx } = createService({
      recordStatus: MaintenanceStatus.IN_PROGRESS,
    });

    await expect(
      service.complete('maintenance-id', { odometer: 99 }, manager),
    ).rejects.toThrow(
      'Maintenance odometer cannot be below the vehicle odometer',
    );
    expect(tx.maintenanceRecord.update).not.toHaveBeenCalled();
  });
});
