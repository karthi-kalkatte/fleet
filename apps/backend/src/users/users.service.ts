import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UserRole, UserStatus } from '../generated/prisma/client.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';

const STAFF_ROLES: UserRole[] = [UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.ACCOUNTANT, UserRole.PARTNER];

const publicSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  role: true,
  status: true,
  createdAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findStaff() {
    return this.prisma.user.findMany({
      where: { role: { in: STAFF_ROLES } },
      select: publicSelect,
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
    });
  }

  async create(dto: CreateUserDto) {
    const existing = await this.prisma.user.findUnique({ where: { phone: dto.phone } });
    if (existing) throw new ConflictException('A user with this phone number already exists');

    if (dto.email) {
      const emailTaken = await this.prisma.user.findUnique({ where: { email: dto.email } });
      if (emailTaken) throw new ConflictException('A user with this email already exists');
    }

    return this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        phone: dto.phone,
        email: dto.email ?? null,
        role: dto.role,
      },
      select: publicSelect,
    });
  }

  async update(id: string, actorId: string, dto: UpdateUserDto) {
    if (id === actorId) {
      throw new ForbiddenException('You cannot change your own role or status');
    }
    if (dto.role === undefined && dto.status === undefined) {
      throw new BadRequestException('Nothing to update');
    }

    const target = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true },
    });
    if (!target || !STAFF_ROLES.includes(target.role)) {
      throw new NotFoundException('User not found');
    }
    if (target.role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Super admin accounts cannot be changed here');
    }

    return this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.role !== undefined && { role: dto.role }),
        ...(dto.status !== undefined && { status: dto.status as UserStatus }),
      },
      select: publicSelect,
    });
  }
}
