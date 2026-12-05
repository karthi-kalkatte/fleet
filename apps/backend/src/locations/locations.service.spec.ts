import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { LocationsService } from './locations.service.js';

describe('LocationsService assignments', () => {
  let service: LocationsService;
  const prisma: Record<string, any> = {
    location: { findUnique: jest.fn() },
    vehicle: { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    booking: { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [LocationsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(LocationsService);
  });

  it('does not move a vehicle already assigned to another location', async () => {
    prisma.location.findUnique.mockResolvedValueOnce({ id: 'L1' });
    prisma.vehicle.findUnique.mockResolvedValueOnce({ id: 'V', locationId: 'L2' });

    await expect(service.assignVehicle('L1', 'V')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.vehicle.update).not.toHaveBeenCalled();
  });

  it('assigns an unassigned vehicle to the location', async () => {
    prisma.location.findUnique.mockResolvedValueOnce({ id: 'L1' });
    prisma.vehicle.findUnique.mockResolvedValueOnce({ id: 'V', locationId: null });
    prisma.vehicle.update.mockResolvedValueOnce({ id: 'V', locationId: 'L1' });

    await service.assignVehicle('L1', 'V');

    expect(prisma.vehicle.update).toHaveBeenCalledWith(expect.objectContaining({ data: { locationId: 'L1' } }));
  });

  it('only unassigns a vehicle that belongs to this location', async () => {
    prisma.location.findUnique.mockResolvedValueOnce({ id: 'L1' });
    prisma.vehicle.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(service.unassignVehicle('L1', 'V')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.vehicle.updateMany).toHaveBeenCalledWith({
      where: { id: 'V', locationId: 'L1' },
      data: { locationId: null },
    });
  });

  it('refuses to assign a route to a missing location', async () => {
    prisma.location.findUnique.mockResolvedValueOnce(null);

    await expect(service.assignRoute('missing', 'B')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.booking.update).not.toHaveBeenCalled();
  });
});
