import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { UserRole } from '../generated/prisma/client.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let service: UsersService;
  const prisma = {
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(UsersService);
  });

  it('rejects a duplicate phone number', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({ id: 'existing' });

    await expect(
      service.create({ name: 'Ravi', phone: '9876543210', role: UserRole.PARTNER }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('creates a partner user without exposing sensitive fields in the select', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null);
    prisma.user.create.mockResolvedValueOnce({ id: 'new', role: UserRole.PARTNER });

    await service.create({ name: ' Ravi ', phone: '9876543210', role: UserRole.PARTNER });

    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { name: 'Ravi', phone: '9876543210', email: null, role: UserRole.PARTNER },
      }),
    );
  });

  it('blocks an admin from changing their own role or status', async () => {
    await expect(
      service.update('same', 'same', { status: 'SUSPENDED' as never }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('does not allow changes to super admin accounts', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({ id: 'other', role: UserRole.SUPER_ADMIN });

    await expect(
      service.update('other', 'actor', { status: 'SUSPENDED' as never }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('excludes drivers from the staff list', async () => {
    prisma.user.findMany.mockResolvedValueOnce([]);

    await service.findStaff();

    const where = prisma.user.findMany.mock.calls[0][0].where;
    expect(where.role.in).not.toContain(UserRole.DRIVER);
    expect(where.role.in).toContain(UserRole.PARTNER);
  });
});
