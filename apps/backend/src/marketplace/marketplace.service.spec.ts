import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { MarketplaceService } from './marketplace.service.js';

describe('MarketplaceService award', () => {
  let service: MarketplaceService;
  const admin = { id: 'admin-1', role: 'MANAGER' as const };
  const prisma: Record<string, any> = {
    vehicleRequirement: { findUnique: jest.fn(), update: jest.fn() },
    marketBid: { findFirst: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    marketAward: { create: jest.fn() },
    auditLog: { create: jest.fn() },
    $transaction: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((cb: (tx: unknown) => unknown) => cb(prisma));
    const moduleRef = await Test.createTestingModule({
      providers: [MarketplaceService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(MarketplaceService);
  });

  const bid = { id: 'bid-1', supplierId: 'sup-1', amount: { toString: () => '26000' }, vehicleNumber: 'KA 59 10 2345', status: 'SUBMITTED' };

  it('awards the bid, marks the rest not selected and closes the requirement', async () => {
    prisma.vehicleRequirement.findUnique.mockResolvedValueOnce({ status: 'OPEN' });
    prisma.marketBid.findFirst.mockResolvedValueOnce(bid);
    prisma.marketAward.create.mockResolvedValueOnce({ id: 'award-1' });

    await service.award('req-1', { bidId: 'bid-1' }, admin);

    expect(prisma.marketBid.update).toHaveBeenCalledWith({ where: { id: 'bid-1' }, data: { status: 'SELECTED' } });
    expect(prisma.marketBid.updateMany).toHaveBeenCalledWith({
      where: { requirementId: 'req-1', status: 'SUBMITTED' },
      data: { status: 'NOT_SELECTED' },
    });
    expect(prisma.vehicleRequirement.update).toHaveBeenCalledWith({ where: { id: 'req-1' }, data: { status: 'AWARDED' } });
    expect(prisma.marketAward.create.mock.calls[0][0].data).toMatchObject({
      requirementId: 'req-1',
      bidId: 'bid-1',
      supplierId: 'sup-1',
      vehicleNumber: 'KA 59 10 2345',
    });
  });

  it('refuses to award a requirement that is no longer open', async () => {
    prisma.vehicleRequirement.findUnique.mockResolvedValueOnce({ status: 'AWARDED' });
    await expect(service.award('req-1', { bidId: 'bid-1' }, admin)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.marketAward.create).not.toHaveBeenCalled();
  });

  it('rejects a bid that belongs to another requirement', async () => {
    prisma.vehicleRequirement.findUnique.mockResolvedValueOnce({ status: 'OPEN' });
    prisma.marketBid.findFirst.mockResolvedValueOnce(null);
    await expect(service.award('req-1', { bidId: 'bid-x' }, admin)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.marketBid.update).not.toHaveBeenCalled();
  });

  it('requires a vehicle number when the bid did not name one', async () => {
    prisma.vehicleRequirement.findUnique.mockResolvedValueOnce({ status: 'OPEN' });
    prisma.marketBid.findFirst.mockResolvedValueOnce({ ...bid, vehicleNumber: null });
    await expect(service.award('req-1', { bidId: 'bid-1' }, admin)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.marketAward.create).not.toHaveBeenCalled();
  });
});
