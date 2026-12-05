import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DriverStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateVehicleDto } from './dto/create-vehicle.dto.js';
import { UpdateVehicleDto } from './dto/update-vehicle.dto.js';

@Injectable()
export class VehiclesService {
  constructor(private readonly prisma: PrismaService) {}

  private handleDatabaseError(error: unknown): never {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('Vehicle registration already exists');
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2003'
    ) {
      throw new BadRequestException('Invalid driver assignment');
    }
    throw error;
  }

  private async validateDriver(driverId?: string | null) {
    if (driverId === undefined || driverId === null) return;

    const driver = await this.prisma.driverProfile.findUnique({
      where: { id: driverId },
      select: { id: true, status: true },
    });

    if (!driver || driver.status !== DriverStatus.ACTIVE) {
      throw new BadRequestException('Assigned driver must be active');
    }
  }

  async create(dto: CreateVehicleDto) {
    await this.validateDriver(dto.assignedDriverId);

    try {
      return await this.prisma.vehicle.create({
        data: {
          registrationNumber: dto.registrationNumber.trim().toUpperCase(),
          make: dto.make,
          model: dto.model,
          year: dto.year,
          capacityKg: dto.capacityKg,
          currentOdometer: dto.currentOdometer,
          ...(dto.assignedDriverId !== undefined
            ? { assignedDriverId: dto.assignedDriverId }
            : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        },
        include: {
          assignedDriver: {
            include: {
              user: {
                select: { id: true, name: true, phone: true },
              },
            },
          },
        },
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async findAll() {
    return this.prisma.vehicle.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        assignedDriver: {
          include: {
            user: {
              select: { id: true, name: true, phone: true },
            },
          },
        },
      },
    });
  }

  async findAvailable() {
    return this.prisma.vehicle.findMany({
      where: {
        status: 'ACTIVE',
        trips: {
          none: {
            status: { in: ['CREATED', 'IN_PROGRESS'] },
          },
        },
      },
      select: {
        id: true,
        registrationNumber: true,
        make: true,
        model: true,
        currentOdometer: true,
      },
      orderBy: { registrationNumber: 'asc' },
    });
  }

  async findOne(id: string) {
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id },
      include: {
        assignedDriver: {
          include: {
            user: {
              select: { id: true, name: true, phone: true },
            },
          },
        },
      },
    });

    if (!vehicle) {
      throw new NotFoundException('Vehicle not found');
    }

    return vehicle;
  }

  async update(id: string, dto: UpdateVehicleDto) {
    await this.findOne(id);
    await this.validateDriver(dto.assignedDriverId);

    try {
      return await this.prisma.vehicle.update({
        where: { id },
        data: {
          ...(dto.registrationNumber !== undefined
            ? {
                registrationNumber: dto.registrationNumber
                  .trim()
                  .toUpperCase(),
              }
            : {}),
          ...(dto.make !== undefined ? { make: dto.make } : {}),
          ...(dto.model !== undefined ? { model: dto.model } : {}),
          ...(dto.year !== undefined ? { year: dto.year } : {}),
          ...(dto.capacityKg !== undefined
            ? { capacityKg: dto.capacityKg }
            : {}),
          ...(dto.currentOdometer !== undefined
            ? { currentOdometer: dto.currentOdometer }
            : {}),
          ...(dto.assignedDriverId !== undefined
            ? { assignedDriverId: dto.assignedDriverId }
            : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        },
        include: {
          assignedDriver: {
            include: {
              user: {
                select: { id: true, name: true, phone: true },
              },
            },
          },
        },
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }
}
