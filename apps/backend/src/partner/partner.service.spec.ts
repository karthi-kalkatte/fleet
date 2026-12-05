import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { PartnerService } from './partner.service.js';

const FINANCIAL_FIELDS = ['freightAmount', 'estimatedRevenue', 'actualRevenue', 'totalDistanceKm', 'currentOdometer', 'customerId', 'customer', 'notes'];

describe('PartnerService', () => {
  let service: PartnerService;
  const prisma = {
    vehicle: { findMany: jest.fn() },
    booking: { findMany: jest.fn() },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [PartnerService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(PartnerService);
  });

  it('returns only active vehicles with no running trip or scheduled booking', async () => {
    prisma.vehicle.findMany.mockResolvedValueOnce([]);

    await service.availableVehicles();

    const args = prisma.vehicle.findMany.mock.calls[0][0];
    expect(args.where.status).toBe('ACTIVE');
    expect(args.where.trips.none.status.in).toEqual(['CREATED', 'IN_PROGRESS']);
    expect(args.where.bookings.none.status.in).toEqual(['SCHEDULED', 'IN_TRANSIT']);
  });

  it('never selects financial or customer fields for vehicles', async () => {
    prisma.vehicle.findMany.mockResolvedValueOnce([]);

    await service.availableVehicles();

    const select = Object.keys(prisma.vehicle.findMany.mock.calls[0][0].select);
    for (const field of FINANCIAL_FIELDS) expect(select).not.toContain(field);
  });

  it('returns only unassigned requested bookings as open routes without fares or customers', async () => {
    prisma.booking.findMany.mockResolvedValueOnce([]);

    await service.openRoutes();

    const args = prisma.booking.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ status: 'REQUESTED', vehicleId: null });
    for (const field of FINANCIAL_FIELDS) expect(Object.keys(args.select)).not.toContain(field);
  });
});
