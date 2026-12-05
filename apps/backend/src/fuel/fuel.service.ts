import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FuelEntryStatus,
  NotificationType,
  TripStatus,
  UserRole,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { S3StorageService } from '../storage/s3-storage.service.js';
import { fromCents, toCents } from '../payroll/payroll-calculations.js';
import { CreateFuelEntryDto } from './dto/create-fuel-entry.dto.js';
import { calculateFuelCost } from './fuel-calculations.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

@Injectable()
export class FuelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3StorageService,
  ) {}

  private isAdmin(user: AuthUser): boolean {
    return (
      user.role === UserRole.SUPER_ADMIN ||
      user.role === UserRole.MANAGER ||
      user.role === UserRole.ACCOUNTANT
    );
  }

  private assertAdmin(user: AuthUser): void {
    if (!this.isAdmin(user)) {
      throw new ForbiddenException(
        'Only finance and operations staff can review fuel',
      );
    }
  }

  private dateRange(from?: string, to?: string) {
    const parse = (value: string) => {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        throw new BadRequestException('Invalid date filter');
      }
      return new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
      );
    };
    const start = from ? parse(from) : undefined;
    const end = to ? parse(to) : undefined;
    if (start && end && end < start) {
      throw new BadRequestException(
        'The end date must not precede the start date',
      );
    }
    return {
      ...(start ? { gte: start } : {}),
      ...(end ? { lt: new Date(end.getTime() + 24 * 60 * 60 * 1000) } : {}),
    };
  }

  async create(dto: CreateFuelEntryDto, user: AuthUser) {
    const isDriver = user.role === UserRole.DRIVER;
    const isAdmin =
      user.role === UserRole.SUPER_ADMIN ||
      user.role === UserRole.MANAGER ||
      user.role === UserRole.ACCOUNTANT;

    if (!isDriver && !isAdmin) {
      throw new ForbiddenException('You cannot create fuel entries');
    }

    const trip = await this.prisma.trip.findUnique({
      where: { id: dto.tripId },
      include: {
        driver: {
          select: {
            id: true,
            userId: true,
            user: { select: { name: true, status: true } },
          },
        },
        vehicle: { select: { id: true, registrationNumber: true } },
      },
    });
    if (!trip) throw new NotFoundException('Trip not found');
    if (isDriver && trip.driver.userId !== user.id) {
      throw new ForbiddenException(
        'You can only submit fuel for your own trips',
      );
    }
    if (
      trip.status !== TripStatus.IN_PROGRESS &&
      trip.status !== TripStatus.COMPLETED
    ) {
      throw new ConflictException(
        'Fuel can only be recorded for an in-progress or completed trip',
      );
    }
    if (trip.driver.user.status !== 'ACTIVE') {
      throw new ForbiddenException('An active driver account is required');
    }
    if (trip.startOdometer === null) {
      throw new BadRequestException(
        'The trip must be started before fuel can be recorded',
      );
    }
    if (dto.odometer !== undefined && dto.odometer < Number(trip.startOdometer)) {
      throw new BadRequestException(
        'Fuel odometer cannot be lower than the trip starting odometer',
      );
    }
    if (
      dto.odometer !== undefined &&
      trip.status === TripStatus.COMPLETED &&
      (trip.endOdometer === null || dto.odometer > Number(trip.endOdometer))
    ) {
      throw new BadRequestException(
        'Fuel odometer cannot exceed the completed trip ending odometer',
      );
    }
    if (dto.receiptKey) {
      await this.storage.assertReceiptObject(dto.receiptKey, user.id, trip.id);
    }

    const totalCost = calculateFuelCost(dto.volumeLiters, dto.unitPrice);
    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.fuelEntry.create({
        data: {
          tripId: trip.id,
          driverId: trip.driver.id,
          vehicleId: trip.vehicle.id,
          submittedById: user.id,
          volumeLiters: dto.volumeLiters.toFixed(3),
          unitPrice: dto.unitPrice.toFixed(2),
          totalCost,
          fuelStation: dto.fuelStation?.trim() || null,
          odometer: dto.odometer !== undefined ? dto.odometer.toFixed(2) : null,
          receiptKey: dto.receiptKey ?? null,
          isFullTank: dto.isFullTank,
        },
        include: {
          trip: { select: { tripNumber: true } },
          vehicle: { select: { registrationNumber: true } },
        },
      });
      const reviewers = await tx.user.findMany({
        where: {
          role: {
            in: [UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.ACCOUNTANT],
          },
          status: 'ACTIVE',
        },
        select: { id: true },
      });
      if (reviewers.length > 0) {
        await tx.notification.createMany({
          data: reviewers.map((reviewer) => ({
            userId: reviewer.id,
            title: 'Fuel entry submitted',
            body: `${trip.driver.user.name} has a fuel entry of ${dto.volumeLiters.toFixed(2)} L for ${trip.tripNumber} (${trip.vehicle.registrationNumber}). Created by ${isDriver ? 'the driver' : 'an administrator'}.`,
            type: NotificationType.FUEL_ENTRY_SUBMITTED,
            data: { fuelEntryId: entry.id, tripId: trip.id },
          })),
        });
      }
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'FUEL_ENTRY_SUBMITTED',
          entityType: 'FuelEntry',
          entityId: entry.id,
          metadata: {
            tripId: trip.id,
            vehicleId: trip.vehicle.id,
            volumeLiters: dto.volumeLiters,
            totalCost,
          },
        },
      });
      return entry;
    });
  }

  async update(
    id: string,
    dto: {
      volumeLiters?: number;
      unitPrice?: number;
      odometer?: number;
      fuelStation?: string | null;
      isFullTank?: boolean;
    },
    user: AuthUser,
  ) {
    this.assertAdmin(user);
    const entry = await this.prisma.fuelEntry.findUnique({ where: { id } });
    if (!entry) throw new NotFoundException('Fuel entry not found');
    if (entry.status !== FuelEntryStatus.PENDING) {
      throw new ConflictException('Only pending entries can be edited');
    }

    const volumeLiters = dto.volumeLiters ?? Number(entry.volumeLiters);
    const unitPrice = dto.unitPrice ?? Number(entry.unitPrice);
    const totalCost = calculateFuelCost(volumeLiters, unitPrice);

    return this.prisma.fuelEntry.update({
      where: { id },
      data: {
        volumeLiters: volumeLiters.toFixed(3),
        unitPrice: unitPrice.toFixed(2),
        totalCost,
        ...(dto.odometer !== undefined ? { odometer: dto.odometer.toFixed(2) } : {}),
        ...(dto.fuelStation !== undefined ? { fuelStation: dto.fuelStation?.trim() || null } : {}),
        ...(dto.isFullTank !== undefined ? { isFullTank: dto.isFullTank } : {}),
      },
      include: {
        trip: { select: { tripNumber: true } },
        vehicle: { select: { registrationNumber: true } },
        driver: { select: { user: { select: { name: true, phone: true } } } },
      },
    });
  }

  async listMine(user: AuthUser) {
    if (user.role !== UserRole.DRIVER) {
      throw new ForbiddenException(
        'Only drivers can view their own fuel entries',
      );
    }
    return this.prisma.fuelEntry.findMany({
      where: { submittedById: user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        trip: { select: { id: true, tripNumber: true } },
        vehicle: { select: { registrationNumber: true } },
      },
    });
  }

  async listEntries(
    user: AuthUser,
    options: {
      status?: FuelEntryStatus;
      vehicleId?: string;
      from?: string;
      to?: string;
    },
  ) {
    this.assertAdmin(user);
    if (
      options.status &&
      !Object.values(FuelEntryStatus).includes(options.status)
    ) {
      throw new BadRequestException('Invalid fuel entry status');
    }
    return this.prisma.fuelEntry.findMany({
      where: {
        ...(options.status ? { status: options.status } : {}),
        ...(options.vehicleId ? { vehicleId: options.vehicleId } : {}),
        createdAt: { ...this.dateRange(options.from, options.to) },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        trip: {
          select: {
            id: true,
            tripNumber: true,
            startLocation: true,
            endLocation: true,
          },
        },
        vehicle: { select: { id: true, registrationNumber: true } },
        driver: {
          include: { user: { select: { id: true, name: true, phone: true } } },
        },
        submittedBy: { select: { id: true, name: true } },
        approvedBy: { select: { id: true, name: true } },
      },
    });
  }

  async getReceiptUrl(entryId: string, user: AuthUser) {
    const entry = await this.prisma.fuelEntry.findUnique({
      where: { id: entryId },
      select: { submittedById: true, receiptKey: true },
    });
    if (!entry) throw new NotFoundException('Fuel entry not found');
    if (!this.isAdmin(user) && entry.submittedById !== user.id) {
      throw new ForbiddenException('You cannot access this fuel receipt');
    }
    if (!entry.receiptKey) {
      throw new NotFoundException('This fuel entry has no receipt');
    }
    return {
      downloadUrl: await this.storage.createReceiptDownloadUrl(
        entry.receiptKey,
      ),
      expiresIn: 300,
    };
  }

  async approve(entryId: string, user: AuthUser) {
    this.assertAdmin(user);
    return this.review(entryId, FuelEntryStatus.APPROVED, undefined, user.id);
  }

  async reject(entryId: string, reason: string, user: AuthUser) {
    this.assertAdmin(user);
    const normalizedReason = reason.trim();
    if (!normalizedReason) {
      throw new BadRequestException('A rejection reason is required');
    }
    return this.review(
      entryId,
      FuelEntryStatus.REJECTED,
      normalizedReason,
      user.id,
    );
  }

  private async review(
    entryId: string,
    status: FuelEntryStatus,
    rejectionReason: string | undefined,
    reviewerId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.fuelEntry.findUnique({
        where: { id: entryId },
        select: { id: true, driverId: true, vehicleId: true },
      });
      if (!entry) throw new NotFoundException('Fuel entry not found');

      const updated = await tx.fuelEntry.updateMany({
        where: { id: entryId, status: FuelEntryStatus.PENDING },
        data: {
          status,
          approvedById: reviewerId,
          approvedAt: new Date(),
          rejectionReason: rejectionReason ?? null,
        },
      });
      if (updated.count !== 1) {
        throw new ConflictException(
          'Only pending fuel entries can be reviewed',
        );
      }

      await tx.auditLog.create({
        data: {
          actorUserId: reviewerId,
          action:
            status === FuelEntryStatus.APPROVED
              ? 'FUEL_ENTRY_APPROVED'
              : 'FUEL_ENTRY_REJECTED',
          entityType: 'FuelEntry',
          entityId: entryId,
          metadata: {
            driverId: entry.driverId,
            vehicleId: entry.vehicleId,
            rejectionReason: rejectionReason ?? null,
          },
        },
      });
      return tx.fuelEntry.findUniqueOrThrow({
        where: { id: entryId },
        include: {
          trip: { select: { tripNumber: true } },
          vehicle: { select: { registrationNumber: true } },
          driver: { include: { user: { select: { name: true } } } },
        },
      });
    });
  }

  async getVehicleHistory(vehicleId: string, user: AuthUser) {
    this.assertAdmin(user);
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id: vehicleId },
      select: { id: true, registrationNumber: true },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');

    const entries = await this.prisma.fuelEntry.findMany({
      where: { vehicleId, status: FuelEntryStatus.APPROVED },
      orderBy: [{ odometer: 'asc' }, { createdAt: 'asc' }],
      include: {
        trip: { select: { tripNumber: true } },
        driver: { include: { user: { select: { name: true } } } },
      },
    });
    const fullTankEntries = entries.filter((entry) => entry.isFullTank);
    const intervals: {
      startOdometer: number;
      endOdometer: number;
      distanceKm: number;
      fuelPurchasedLiters: number;
      purchaseCost: string;
      fullTankMileageKmPerLiter: number;
      purchaseCostPerKm: number;
    }[] = [];

    for (let index = 1; index < fullTankEntries.length; index += 1) {
      const previous = fullTankEntries[index - 1];
      const current = fullTankEntries[index];
      const startOdometer = Number(previous.odometer);
      const endOdometer = Number(current.odometer);
      const distanceKm = endOdometer - startOdometer;
      if (distanceKm <= 0) continue;

      const periodEntries = entries.filter(
        (entry) =>
          Number(entry.odometer) > startOdometer &&
          Number(entry.odometer) <= endOdometer,
      );
      const fuelPurchasedLiters = periodEntries.reduce(
        (sum, entry) => sum + Number(entry.volumeLiters),
        0,
      );
      const purchaseCostCents = periodEntries.reduce(
        (sum, entry) => sum + toCents(entry.totalCost.toString()),
        0,
      );
      if (fuelPurchasedLiters <= 0) continue;

      intervals.push({
        startOdometer,
        endOdometer,
        distanceKm,
        fuelPurchasedLiters,
        purchaseCost: fromCents(purchaseCostCents),
        fullTankMileageKmPerLiter:
          Math.round((distanceKm / fuelPurchasedLiters) * 100) / 100,
        purchaseCostPerKm:
          Math.round((purchaseCostCents / 100 / distanceKm) * 100) / 100,
      });
    }

    const latest = intervals.at(-1);
    const previousIntervals = intervals.slice(-4, -1);
    const previousAverage = previousIntervals.length
      ? previousIntervals.reduce(
          (sum, interval) => sum + interval.fullTankMileageKmPerLiter,
          0,
        ) / previousIntervals.length
      : null;

    return {
      vehicle,
      entries,
      intervals,
      latestFullTankMileageKmPerLiter:
        latest?.fullTankMileageKmPerLiter ?? null,
      fuelEfficiencyAlert:
        latest !== undefined &&
        previousAverage !== null &&
        previousIntervals.length >= 2 &&
        latest.fullTankMileageKmPerLiter < previousAverage * 0.75,
    };
  }

  async getSummary(user: AuthUser, from?: string, to?: string) {
    this.assertAdmin(user);
    const entries = await this.prisma.fuelEntry.findMany({
      where: {
        status: FuelEntryStatus.APPROVED,
        createdAt: { ...this.dateRange(from, to) },
      },
      include: {
        vehicle: { select: { id: true, registrationNumber: true } },
        trip: { select: { id: true, totalDistanceKm: true } },
      },
    });

    let totalPurchaseCostCents = 0;
    const vehicleTotals = new Map<
      string,
      {
        vehicleId: string;
        registrationNumber: string;
        purchaseCostCents: number;
        tripDistances: Map<string, number>;
      }
    >();
    for (const entry of entries) {
      const purchaseCostCents = toCents(entry.totalCost.toString());
      totalPurchaseCostCents += purchaseCostCents;
      const current = vehicleTotals.get(entry.vehicleId) ?? {
        vehicleId: entry.vehicleId,
        registrationNumber: entry.vehicle.registrationNumber,
        purchaseCostCents: 0,
        tripDistances: new Map<string, number>(),
      };
      current.purchaseCostCents += purchaseCostCents;
      if (entry.trip.totalDistanceKm !== null) {
        current.tripDistances.set(
          entry.trip.id,
          Number(entry.trip.totalDistanceKm),
        );
      }
      vehicleTotals.set(entry.vehicleId, current);
    }

    const byVehicle = [...vehicleTotals.values()].map((item) => {
      const distanceKm = [...item.tripDistances.values()].reduce(
        (sum, value) => sum + value,
        0,
      );
      return {
        vehicleId: item.vehicleId,
        registrationNumber: item.registrationNumber,
        purchaseCost: fromCents(item.purchaseCostCents),
        distanceKm,
        purchaseCostPerKm:
          distanceKm > 0
            ? Math.round((item.purchaseCostCents / 100 / distanceKm) * 100) /
              100
            : null,
      };
    });
    const distanceByTrip = new Map<string, number>();
    for (const entry of entries) {
      if (entry.trip.totalDistanceKm !== null) {
        distanceByTrip.set(entry.trip.id, Number(entry.trip.totalDistanceKm));
      }
    }
    const distanceKm = [...distanceByTrip.values()].reduce(
      (sum, value) => sum + value,
      0,
    );

    return {
      totalApprovedFuelPurchases: entries.length,
      totalPurchaseCost: fromCents(totalPurchaseCostCents),
      completedTripDistanceKm: distanceKm,
      purchaseCostPerKm:
        distanceKm > 0
          ? Math.round((totalPurchaseCostCents / 100 / distanceKm) * 100) / 100
          : null,
      byVehicle,
    };
  }
}
