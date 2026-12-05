import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { BidsService } from './bids.service.js';

describe('BidsService', () => {
  let service: BidsService;
  const prisma: Record<string, any> = {
    vehicle: { findFirst: jest.fn() },
    booking: { findFirst: jest.fn() },
    bid: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((cb: (tx: unknown) => unknown) => cb(prisma));
    const moduleRef = await Test.createTestingModule({
      providers: [BidsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(BidsService);
  });

  it('requires exactly one target on a bid', async () => {
    await expect(service.place('p', { amount: 100 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.place('p', { amount: 100, vehicleId: 'v', bookingId: 'b' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.bid.create).not.toHaveBeenCalled();
  });

  it('rejects a bid on a vehicle that is not available', async () => {
    prisma.vehicle.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.place('p', { amount: 100, vehicleId: 'v' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.bid.create).not.toHaveBeenCalled();
  });

  it('rejects a second pending bid on the same route from one partner', async () => {
    prisma.booking.findFirst.mockResolvedValueOnce({ id: 'b' });
    prisma.bid.findFirst.mockResolvedValueOnce({ id: 'existing' });

    await expect(
      service.place('p', { amount: 100, bookingId: 'b' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.bid.create).not.toHaveBeenCalled();
  });

  it('creates a pending bid with a trimmed note and no reviewer fields', async () => {
    prisma.booking.findFirst.mockResolvedValueOnce({ id: 'b' });
    prisma.bid.findFirst.mockResolvedValueOnce(null);
    prisma.bid.create.mockResolvedValueOnce({ id: 'new' });

    await service.place('p', { amount: 5000, bookingId: 'b', note: '  Can start Monday  ' });

    const data = prisma.bid.create.mock.calls[0][0].data;
    expect(data).toEqual({
      partnerId: 'p',
      vehicleId: null,
      bookingId: 'b',
      amount: 5000,
      note: 'Can start Monday',
    });
  });

  it('hides driver details from the partner until the bid is accepted', async () => {
    const driver = { licenseNumber: 'KA-1', user: { name: 'Ravi', phone: '9000000001' } };
    prisma.bid.findMany.mockResolvedValueOnce([
      { id: 'pending', status: 'PENDING', vehicle: { id: 'v', registrationNumber: 'MH01', assignedDriver: driver }, booking: null },
      { id: 'won', status: 'ACCEPTED', vehicle: { id: 'v', registrationNumber: 'MH01', assignedDriver: driver }, booking: null },
    ]);

    const [pending, won] = await service.listForPartner('p');

    expect(pending.driver).toBeNull();
    expect(won.driver).toEqual({ name: 'Ravi', phone: '9000000001', licenseNumber: 'KA-1' });
  });

  it('uses the booking driver before the vehicle driver for route bids', async () => {
    const bookingDriver = { licenseNumber: 'BK-1', user: { name: 'Asha', phone: '9000000002' } };
    const vehicleDriver = { licenseNumber: 'VH-1', user: { name: 'Ravi', phone: '9000000001' } };
    prisma.bid.findMany.mockResolvedValueOnce([
      {
        id: 'won',
        status: 'ACCEPTED',
        vehicle: null,
        booking: {
          id: 'b',
          bookingNumber: 'BK',
          pickupLocation: 'A',
          dropLocation: 'B',
          driver: bookingDriver,
          vehicle: { assignedDriver: vehicleDriver },
        },
      },
    ]);

    const [won] = await service.listForPartner('p');

    expect(won.driver).toEqual({ name: 'Asha', phone: '9000000002', licenseNumber: 'BK-1' });
    expect(won.booking).toEqual({ id: 'b', bookingNumber: 'BK', pickupLocation: 'A', dropLocation: 'B' });
  });

  it('does not allow reviewing a bid twice', async () => {
    prisma.bid.findUnique.mockResolvedValueOnce({ id: 'x', status: 'ACCEPTED', vehicleId: 'v', bookingId: null });

    await expect(
      service.review('x', 'admin', { status: 'REJECTED' as never }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.bid.update).not.toHaveBeenCalled();
  });

  it('rejects all other pending bids on the same target when one is accepted', async () => {
    prisma.bid.findUnique.mockResolvedValueOnce({ id: 'x', status: 'PENDING', vehicleId: null, bookingId: 'b' });
    prisma.booking.findFirst.mockResolvedValueOnce({ id: 'b' });
    prisma.bid.update.mockResolvedValueOnce({ id: 'x', status: 'ACCEPTED' });

    await service.review('x', 'admin', { status: 'ACCEPTED' as never });

    const call = prisma.bid.updateMany.mock.calls[0][0];
    expect(call.where).toEqual(expect.objectContaining({ bookingId: 'b', status: 'PENDING', id: { not: 'x' } }));
    expect(call.data.status).toBe('REJECTED');
  });

  it('refuses to accept a bid whose target has since become unavailable', async () => {
    prisma.bid.findUnique.mockResolvedValueOnce({ id: 'x', status: 'PENDING', vehicleId: 'v', bookingId: null });
    prisma.vehicle.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.review('x', 'admin', { status: 'ACCEPTED' as never }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.bid.update).not.toHaveBeenCalled();
  });
});
