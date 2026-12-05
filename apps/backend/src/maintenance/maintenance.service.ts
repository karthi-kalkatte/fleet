import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MaintenanceStatus,
  TripStatus,
  UserRole,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CompleteMaintenanceRecordDto } from './dto/complete-maintenance-record.dto.js';
import { CreateMaintenanceRecordDto } from './dto/create-maintenance-record.dto.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

@Injectable()
export class MaintenanceService {
  constructor(private readonly prisma: PrismaService) {}

  private assertManager(user: AuthUser) {
    if (user.role !== UserRole.SUPER_ADMIN && user.role !== UserRole.MANAGER) {
      throw new ForbiddenException(
        'Only managers can manage vehicle maintenance',
      );
    }
  }

  private dateOnly(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException('Date must use YYYY-MM-DD format');
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException('Invalid maintenance date');
    }
    return date;
  }

  private handleConcurrentUpdate(error: unknown): never {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2034'
    ) {
      throw new ConflictException(
        'Vehicle maintenance changed concurrently. Please retry.',
      );
    }
    throw error;
  }

  async list(user: AuthUser, vehicleId?: string) {
    this.assertManager(user);
    return this.prisma.maintenanceRecord.findMany({
      where: vehicleId ? { vehicleId } : undefined,
      orderBy: [
        { status: 'asc' },
        { scheduledAt: 'asc' },
        { createdAt: 'desc' },
      ],
      include: {
        vehicle: {
          select: {
            id: true,
            registrationNumber: true,
            status: true,
            currentOdometer: true,
          },
        },
        createdBy: { select: { id: true, name: true } },
      },
    });
  }

  async create(dto: CreateMaintenanceRecordDto, user: AuthUser) {
    this.assertManager(user);
    if (!dto.scheduledAt && dto.dueOdometer === undefined) {
      throw new BadRequestException(
        'Set a scheduled date, a due odometer, or both',
      );
    }
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id: dto.vehicleId },
      select: { id: true },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');
    const scheduledAt = dto.scheduledAt ? this.dateOnly(dto.scheduledAt) : null;

    return this.prisma.$transaction(async (tx) => {
      const record = await tx.maintenanceRecord.create({
        data: {
          vehicleId: dto.vehicleId,
          createdById: user.id,
          type: dto.type,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          vendor: dto.vendor?.trim() || null,
          scheduledAt,
          dueOdometer: dto.dueOdometer,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'VEHICLE_MAINTENANCE_SCHEDULED',
          entityType: 'MaintenanceRecord',
          entityId: record.id,
          metadata: {
            vehicleId: dto.vehicleId,
            type: dto.type,
            scheduledAt: scheduledAt?.toISOString() ?? null,
            dueOdometer: dto.dueOdometer ?? null,
          },
        },
      });
      return record;
    });
  }

  async start(recordId: string, user: AuthUser) {
    this.assertManager(user);
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const record = await tx.maintenanceRecord.findUnique({
            where: { id: recordId },
            include: {
              vehicle: { select: { id: true, status: true } },
            },
          });
          if (!record)
            throw new NotFoundException('Maintenance record not found');
          if (record.status !== MaintenanceStatus.SCHEDULED) {
            throw new ConflictException(
              'Only scheduled maintenance can be started',
            );
          }

          const [activeTrip, activeMaintenance] = await Promise.all([
            tx.trip.findFirst({
              where: {
                vehicleId: record.vehicleId,
                status: { in: [TripStatus.CREATED, TripStatus.IN_PROGRESS] },
              },
              select: { id: true },
            }),
            tx.maintenanceRecord.findFirst({
              where: {
                vehicleId: record.vehicleId,
                status: MaintenanceStatus.IN_PROGRESS,
                id: { not: recordId },
              },
              select: { id: true },
            }),
          ]);
          if (activeTrip) {
            throw new ConflictException(
              'Maintenance cannot start while the vehicle has an active or assigned trip',
            );
          }
          if (activeMaintenance) {
            throw new ConflictException(
              'Another maintenance task is already in progress for this vehicle',
            );
          }

          const updated = await tx.maintenanceRecord.update({
            where: { id: recordId },
            data: { status: MaintenanceStatus.IN_PROGRESS },
          });
          if (record.vehicle.status === 'ACTIVE') {
            await tx.vehicle.update({
              where: { id: record.vehicleId },
              data: { status: 'MAINTENANCE' },
            });
          }
          await tx.auditLog.create({
            data: {
              actorUserId: user.id,
              action: 'VEHICLE_MAINTENANCE_STARTED',
              entityType: 'MaintenanceRecord',
              entityId: recordId,
              metadata: { vehicleId: record.vehicleId },
            },
          });
          return updated;
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      this.handleConcurrentUpdate(error);
    }
  }

  async complete(
    recordId: string,
    dto: CompleteMaintenanceRecordDto,
    user: AuthUser,
  ) {
    this.assertManager(user);
    const nextDueAt = dto.nextDueAt ? this.dateOnly(dto.nextDueAt) : null;
    const today = this.dateOnly(new Date().toISOString().slice(0, 10));
    if (nextDueAt && nextDueAt < today) {
      throw new BadRequestException('Next due date cannot be in the past');
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const record = await tx.maintenanceRecord.findUnique({
            where: { id: recordId },
            include: {
              vehicle: { select: { id: true, currentOdometer: true } },
            },
          });
          if (!record)
            throw new NotFoundException('Maintenance record not found');
          if (record.status !== MaintenanceStatus.IN_PROGRESS) {
            throw new ConflictException(
              'Only in-progress maintenance can be completed',
            );
          }
          if (dto.odometer < Number(record.vehicle.currentOdometer)) {
            throw new BadRequestException(
              'Maintenance odometer cannot be below the vehicle odometer',
            );
          }
          if (
            dto.nextDueOdometer !== undefined &&
            dto.nextDueOdometer <= dto.odometer
          ) {
            throw new BadRequestException(
              'Next due odometer must be greater than the service odometer',
            );
          }

          const completedAt = new Date();
          const updated = await tx.maintenanceRecord.update({
            where: { id: recordId },
            data: {
              status: MaintenanceStatus.COMPLETED,
              completedAt,
              odometer: dto.odometer,
              ...(dto.cost !== undefined ? { cost: dto.cost } : {}),
              nextDueAt,
              nextDueOdometer: dto.nextDueOdometer,
            },
          });
          await tx.vehicle.update({
            where: { id: record.vehicleId },
            data: { currentOdometer: dto.odometer },
          });
          await tx.auditLog.create({
            data: {
              actorUserId: user.id,
              action: 'VEHICLE_MAINTENANCE_COMPLETED',
              entityType: 'MaintenanceRecord',
              entityId: recordId,
              metadata: {
                vehicleId: record.vehicleId,
                odometer: dto.odometer,
                cost: dto.cost ?? null,
                nextDueAt: nextDueAt?.toISOString() ?? null,
                nextDueOdometer: dto.nextDueOdometer ?? null,
              },
            },
          });
          return updated;
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      this.handleConcurrentUpdate(error);
    }
  }

  async cancel(recordId: string, user: AuthUser) {
    this.assertManager(user);
    const record = await this.prisma.maintenanceRecord.findUnique({
      where: { id: recordId },
      select: { id: true, vehicleId: true, status: true },
    });
    if (!record) throw new NotFoundException('Maintenance record not found');
    if (
      record.status !== MaintenanceStatus.SCHEDULED &&
      record.status !== MaintenanceStatus.IN_PROGRESS
    ) {
      throw new ConflictException(
        'This maintenance record cannot be cancelled',
      );
    }
    return this.prisma.$transaction(async (tx) => {
      const update = await tx.maintenanceRecord.updateMany({
        where: {
          id: recordId,
          status: {
            in: [MaintenanceStatus.SCHEDULED, MaintenanceStatus.IN_PROGRESS],
          },
        },
        data: { status: MaintenanceStatus.CANCELLED },
      });
      if (update.count !== 1) {
        throw new ConflictException(
          'Maintenance record changed before it could be cancelled',
        );
      }
      const updated = await tx.maintenanceRecord.findUniqueOrThrow({
        where: { id: recordId },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'VEHICLE_MAINTENANCE_CANCELLED',
          entityType: 'MaintenanceRecord',
          entityId: recordId,
          metadata: {
            vehicleId: record.vehicleId,
            previousStatus: record.status,
          },
        },
      });
      return updated;
    });
  }
}
