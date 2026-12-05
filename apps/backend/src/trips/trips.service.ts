import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  DriverStatus,
  NotificationType,
  Prisma,
  TripStatus,
  TripUpdateType,
  UserRole,
  VehicleStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateTripDto } from './dto/create-trip.dto.js';
import { CompleteTripDto } from './dto/complete-trip.dto.js';
import { StartTripDto } from './dto/start-trip.dto.js';
import { OdometerPhotoUploadDto } from './dto/odometer-photo-upload.dto.js';
import { S3StorageService } from '../storage/s3-storage.service.js';
import { SyncGpsDto } from './dto/sync-gps.dto.js';
import { CreateTripUpdateDto } from './dto/create-trip-update.dto.js';
import { TrackingGateway } from './tracking.gateway.js';
import { VendorService } from '../vendor/vendor.service.js';
import { computeTripSettlement } from './trip-settlement.js';
import { CreateTripChargeDto } from './dto/trip-charge.dto.js';
import { CreateTripClaimDto, ReviewTripClaimDto } from './dto/trip-claim.dto.js';
import { ConfirmTripDocumentDto } from './dto/confirm-trip-document.dto.js';
import { UpdateTripLrDto } from './dto/update-trip-lr.dto.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

const ACTIVE_TRIP_STATUSES = [TripStatus.CREATED, TripStatus.IN_PROGRESS];

const TRIP_INCLUDE = {
  driver: { include: { user: { select: { id: true, name: true, phone: true } } } },
  vehicle: { select: { registrationNumber: true, make: true, model: true } },
  vendor: { select: { id: true, name: true, vendorCode: true } },
} as const;

@Injectable()
export class TripsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly trackingGateway: TrackingGateway,
    private readonly storage: S3StorageService,
    private readonly vendors: VendorService,
  ) {}

  private isManager(user: AuthUser): boolean {
    return user.role === UserRole.SUPER_ADMIN || user.role === UserRole.MANAGER;
  }

  private async getDriverProfileId(user: AuthUser): Promise<string> {
    const profile = await this.prisma.driverProfile.findUnique({
      where: { userId: user.id },
      select: { id: true, status: true },
    });

    if (!profile || profile.status !== DriverStatus.ACTIVE) {
      throw new ForbiddenException('An active driver profile is required');
    }

    return profile.id;
  }

  private async assertTripAccess(tripId: string, user: AuthUser) {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      include: {
        driver: {
          include: {
            user: {
              select: { id: true, name: true, phone: true },
            },
          },
        },
        vehicle: true,
        createdBy: {
          select: { id: true, name: true, role: true },
        },
      },
    });

    if (!trip) {
      throw new NotFoundException('Trip not found');
    }

    if (!this.isManager(user) && trip.driver.userId !== user.id) {
      throw new ForbiddenException('You cannot access this trip');
    }

    return trip;
  }

  private async notifyManagers(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    title: string,
    body: string,
    type: NotificationType,
    tripId: string,
  ) {
    const managers = await tx.user.findMany({
      where: {
        role: {
          in: [UserRole.SUPER_ADMIN, UserRole.MANAGER],
        },
        status: 'ACTIVE',
      },
      select: { id: true },
    });

    if (managers.length === 0) return;

    await tx.notification.createMany({
      data: managers.map((manager) => ({
        userId: manager.id,
        title,
        body,
        type,
        data: { tripId },
      })),
    });
  }

  async create(dto: CreateTripDto, user: AuthUser) {
    if (dto.estimatedRevenue !== undefined && !this.isManager(user)) {
      throw new ForbiddenException(
        'Only managers can set estimated trip revenue',
      );
    }

    const managerOnlyFields = [
      dto.vendorId,
      dto.freightCharges,
      dto.loadingCharges,
      dto.unloadingCharges,
    ];
    if (managerOnlyFields.some((v) => v !== undefined) && !this.isManager(user)) {
      throw new ForbiddenException('Only managers can set vendor and charges');
    }

    const driverId = this.isManager(user)
      ? dto.driverId
      : await this.getDriverProfileId(user);

    if (!driverId) {
      throw new BadRequestException(
        'driverId is required when creating a trip as a manager',
      );
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const driver = await tx.driverProfile.findUnique({
            where: { id: driverId },
            include: {
              user: {
                select: { id: true, status: true },
              },
            },
          });

          if (
            !driver ||
            driver.status !== DriverStatus.ACTIVE ||
            driver.user.status !== 'ACTIVE'
          ) {
            throw new BadRequestException('Driver is not active');
          }

          const vehicle = await tx.vehicle.findUnique({
            where: { id: dto.vehicleId },
          });

          if (!vehicle || vehicle.status !== VehicleStatus.ACTIVE) {
            throw new BadRequestException('Vehicle is not active');
          }

          if (dto.vendorId) {
            const vendor = await tx.supplier.findUnique({
              where: { id: dto.vendorId },
              select: { status: true },
            });
            if (!vendor || vendor.status !== 'ACTIVE') {
              throw new BadRequestException('Vendor is not active');
            }
          }

          const existingTrip = await tx.trip.findFirst({
            where: {
              status: { in: ACTIVE_TRIP_STATUSES },
              OR: [{ driverId }, { vehicleId: dto.vehicleId }],
            },
            select: { id: true, tripNumber: true },
          });

          if (existingTrip) {
            throw new ConflictException(
              `Driver or vehicle already has an active trip (${existingTrip.tripNumber})`,
            );
          }

          const tripNumber = `FT-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`;

          const createdTrip = await tx.trip.create({
            data: {
              tripNumber,
              driverId,
              vehicleId: dto.vehicleId,
              createdById: user.id,
              startLocation: dto.startLocation,
              endLocation: dto.endLocation,
              ...(dto.startLatitude !== undefined
                ? { startLatitude: dto.startLatitude }
                : {}),
              ...(dto.startLongitude !== undefined
                ? { startLongitude: dto.startLongitude }
                : {}),
              ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
              ...(dto.estimatedRevenue !== undefined
                ? { estimatedRevenue: dto.estimatedRevenue }
                : {}),
              ...(dto.vendorId !== undefined ? { vendorId: dto.vendorId } : {}),
              ...(dto.scheduledDate !== undefined
                ? { scheduledDate: new Date(dto.scheduledDate) }
                : {}),
              ...(dto.vehicleType !== undefined
                ? { vehicleType: dto.vehicleType }
                : {}),
              ...(dto.freightCharges !== undefined
                ? { freightCharges: dto.freightCharges }
                : {}),
              ...(dto.loadingCharges !== undefined
                ? { loadingCharges: dto.loadingCharges }
                : {}),
              ...(dto.unloadingCharges !== undefined
                ? { unloadingCharges: dto.unloadingCharges }
                : {}),
              ...(dto.lrNumber !== undefined ? { lrNumber: dto.lrNumber } : {}),
              ...(dto.lrDetails !== undefined
                ? { lrDetails: dto.lrDetails as unknown as Prisma.InputJsonValue }
                : {}),
              status: TripStatus.CREATED,
            },
            include: {
              driver: {
                include: {
                  user: {
                    select: { id: true, name: true, phone: true },
                  },
                },
              },
              vehicle: true,
            },
          });

          if (this.isManager(user)) {
            await tx.notification.create({
              data: {
                userId: driver.user.id,
                title: 'New trip assigned',
                body: `${tripNumber}: ${dto.startLocation} to ${dto.endLocation}`,
                type: NotificationType.TRIP_ASSIGNED,
                data: { tripId: createdTrip.id },
              },
            });
          }

          return createdTrip;
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2034'
      ) {
        throw new ConflictException('Trip allocation conflict. Please retry.');
      }
      throw error;
    }
  }

  async getLiveTrips(user: AuthUser) {
    if (!this.isManager(user)) {
      throw new ForbiddenException('Only managers can view live tracking');
    }

    const trips = await this.prisma.trip.findMany({
      where: { status: TripStatus.IN_PROGRESS },
      orderBy: { startedAt: 'desc' },
      include: {
        driver: {
          include: {
            user: {
              select: { id: true, name: true, phone: true },
            },
          },
        },
        vehicle: true,
        gpsLocations: {
          orderBy: { recordedAt: 'desc' },
          take: 1,
        },
      },
    });

    return trips.map(({ gpsLocations, ...trip }) => ({
      ...trip,
      latestLocation: gpsLocations[0]
        ? {
            id: gpsLocations[0].id.toString(),
            latitude: Number(gpsLocations[0].latitude),
            longitude: Number(gpsLocations[0].longitude),
            accuracyMeters: gpsLocations[0].accuracyMeters,
            speedKph: gpsLocations[0].speedKph,
            heading: gpsLocations[0].heading,
            recordedAt: gpsLocations[0].recordedAt,
          }
        : null,
    }));
  }

  async findAll(user: AuthUser) {
    const where = this.isManager(user) ? {} : { driver: { userId: user.id } };

    return this.prisma.trip.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        driver: {
          include: {
            user: {
              select: { id: true, name: true, phone: true },
            },
          },
        },
        vehicle: true,
        vendor: { select: { id: true, name: true, vendorCode: true } },
      },
    });
  }

  async findOne(id: string, user: AuthUser) {
    return this.assertTripAccess(id, user);
  }

  async createTripUpdate(
    tripId: string,
    dto: CreateTripUpdateDto,
    user: AuthUser,
  ) {
    if (user.role !== UserRole.DRIVER) {
      throw new ForbiddenException(
        'Only the assigned driver can report trip updates',
      );
    }
    const trip = await this.assertTripAccess(tripId, user);
    if (trip.status !== TripStatus.IN_PROGRESS) {
      throw new ConflictException(
        'Trip updates can only be reported during an active trip',
      );
    }
    const description = dto.description.trim();
    if (!description) {
      throw new BadRequestException('Trip update description is required');
    }

    if (dto.photoKey) {
      await this.storage.assertTripUpdatePhoto(dto.photoKey, user.id, tripId);
    }

    return this.prisma.$transaction(async (tx) => {
      const update = await tx.tripUpdate.create({
        data: {
          tripId,
          driverId: trip.driverId,
          type: dto.type,
          description,
          ...(dto.latitude !== undefined ? { latitude: dto.latitude } : {}),
          ...(dto.longitude !== undefined ? { longitude: dto.longitude } : {}),
          ...(dto.photoKey ? { photoKey: dto.photoKey } : {}),
        },
      });

      const managers = await tx.user.findMany({
        where: {
          role: { in: [UserRole.SUPER_ADMIN, UserRole.MANAGER] },
          status: 'ACTIVE',
        },
        select: { id: true },
      });
      if (managers.length > 0) {
        await tx.notification.createMany({
          data: managers.map((manager) => ({
            userId: manager.id,
            title: this.tripUpdateTitle(dto.type),
            body: `${trip.tripNumber}: ${trip.driver.user.name} · ${trip.vehicle.registrationNumber} — ${description}`,
            type: NotificationType.TRIP_UPDATE,
            data: { tripId, tripUpdateId: update.id },
          })),
        });
      }

      return update;
    });
  }

  async createTripUpdatePhotoUploadUrl(
    tripId: string,
    contentType: string,
    sizeBytes: number,
    user: AuthUser,
  ) {
    if (user.role !== UserRole.DRIVER) {
      throw new ForbiddenException(
        'Only the assigned driver can upload trip update photos',
      );
    }
    const trip = await this.assertTripAccess(tripId, user);
    if (trip.status !== TripStatus.IN_PROGRESS) {
      throw new ConflictException('Trip update photos require an active trip');
    }
    return this.storage.createTripUpdateUploadUrl(
      user.id,
      tripId,
      contentType,
      sizeBytes,
    );
  }

  async getTripUpdatePhotoUrl(
    tripId: string,
    updateId: string,
    user: AuthUser,
  ) {
    await this.assertTripAccess(tripId, user);
    const update = await this.prisma.tripUpdate.findFirst({
      where: { id: updateId, tripId },
      select: { photoKey: true },
    });
    if (!update?.photoKey) {
      throw new NotFoundException('Trip update photo not found');
    }
    return {
      url: await this.storage.createTripUpdateDownloadUrl(update.photoKey),
    };
  }

  async listTripUpdates(tripId: string, user: AuthUser) {
    await this.assertTripAccess(tripId, user);
    const updates = await this.prisma.tripUpdate.findMany({
      where: { tripId },
      orderBy: { createdAt: 'desc' },
      include: { driver: { select: { user: { select: { name: true } } } } },
    });
    return updates.map((update) => ({
      id: update.id,
      type: update.type,
      description: update.description,
      latitude: update.latitude === null ? null : Number(update.latitude),
      longitude: update.longitude === null ? null : Number(update.longitude),
      hasPhoto: update.photoKey !== null,
      createdAt: update.createdAt,
      driver: update.driver.user,
    }));
  }

  private tripUpdateTitle(type: TripUpdateType): string {
    return {
      [TripUpdateType.WAITING_FOR_FUEL]: 'Waiting for fuel',
      [TripUpdateType.WAITING_FOR_LOAD]: 'Waiting for load',
      [TripUpdateType.WAITING_FOR_UNLOAD]: 'Waiting for unload',
      [TripUpdateType.TRIP_DELAYED]: 'Trip delayed',
      [TripUpdateType.ADDITIONAL_DETAILS]: 'Trip update',
      [TripUpdateType.BREAKDOWN]: 'Vehicle breakdown',
      [TripUpdateType.ACCIDENT]: 'Accident reported',
      [TripUpdateType.ROUTE_DIVERSION]: 'Route diversion',
      [TripUpdateType.DELIVERY_ISSUE]: 'Delivery issue',
    }[type];
  }

  async start(id: string, dto: StartTripDto, user: AuthUser) {
    const trip = await this.assertTripAccess(id, user);

    if (trip.status !== TripStatus.CREATED) {
      throw new ConflictException('Only a created trip can be started');
    }

    if (dto.startOdometer < Number(trip.vehicle.currentOdometer)) {
      throw new BadRequestException(
        'Start odometer cannot be lower than the vehicle current odometer',
      );
    }

    if (dto.startOdometerPhotoKey) {
      await this.storage.assertTripOdometerObject(
        dto.startOdometerPhotoKey,
        user.id,
        trip.id,
        'start',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const result = await tx.trip.updateMany({
        where: {
          id,
          status: TripStatus.CREATED,
        },
        data: {
          status: TripStatus.IN_PROGRESS,
          startedAt: new Date(),
          startOdometer: dto.startOdometer,
          ...(dto.startOdometerPhotoKey
            ? { startOdometerPhotoKey: dto.startOdometerPhotoKey }
            : {}),
        },
      });

      if (result.count !== 1) {
        throw new ConflictException('Trip has already been started');
      }

      await this.notifyManagers(
        tx,
        'Trip started',
        `${trip.driver.user.name} started trip ${trip.tripNumber}`,
        NotificationType.TRIP_STARTED,
        trip.id,
      );

      return tx.trip.findUnique({
        where: { id },
        include: {
          driver: {
            include: {
              user: {
                select: { id: true, name: true, phone: true },
              },
            },
          },
          vehicle: true,
        },
      });
    });
  }

  async updateActualRevenue(id: string, actualRevenue: number, user: AuthUser) {
    if (!this.isManager(user)) {
      throw new ForbiddenException('Only managers can update trip revenue');
    }

    const trip = await this.prisma.trip.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (!trip) throw new NotFoundException('Trip not found');
    if (trip.status !== TripStatus.COMPLETED) {
      throw new ConflictException(
        'Actual revenue can only be recorded for a completed trip',
      );
    }

    return this.prisma.trip.update({
      where: { id },
      data: { actualRevenue },
    });
  }

  async complete(id: string, dto: CompleteTripDto, user: AuthUser) {
    const trip = await this.assertTripAccess(id, user);

    if (trip.status !== TripStatus.IN_PROGRESS) {
      throw new ConflictException('Only an in-progress trip can be completed');
    }

    if (trip.startOdometer === null) {
      throw new BadRequestException(
        'Trip has no starting odometer reading and cannot be completed',
      );
    }

    if (dto.endOdometerPhotoKey) {
      await this.storage.assertTripOdometerObject(
        dto.endOdometerPhotoKey,
        user.id,
        trip.id,
        'end',
      );
    }

    if (dto.endOdometer < Number(trip.startOdometer)) {
      throw new BadRequestException(
        'End odometer cannot be lower than start odometer',
      );
    }

    if (dto.endOdometer < Number(trip.vehicle.currentOdometer)) {
      throw new BadRequestException(
        'End odometer cannot be lower than the vehicle current odometer',
      );
    }

    const distance = Number(
      (dto.endOdometer - Number(trip.startOdometer)).toFixed(2),
    );

    return this.prisma.$transaction(async (tx) => {
      const result = await tx.trip.updateMany({
        where: {
          id,
          status: TripStatus.IN_PROGRESS,
        },
        data: {
          status: TripStatus.COMPLETED,
          endOdometer: dto.endOdometer,
          ...(dto.endOdometerPhotoKey
            ? { endOdometerPhotoKey: dto.endOdometerPhotoKey }
            : {}),
          totalDistanceKm: distance,
          completedAt: new Date(),
          ...(dto.endLatitude !== undefined
            ? { endLatitude: dto.endLatitude }
            : {}),
          ...(dto.endLongitude !== undefined
            ? { endLongitude: dto.endLongitude }
            : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        },
      });

      if (result.count !== 1) {
        throw new ConflictException('Trip is no longer in progress');
      }

      await tx.vehicle.update({
        where: { id: trip.vehicleId },
        data: { currentOdometer: dto.endOdometer },
      });

      await this.notifyManagers(
        tx,
        'Trip completed',
        `${trip.driver.user.name} completed trip ${trip.tripNumber}. Distance: ${distance} km`,
        NotificationType.TRIP_COMPLETED,
        trip.id,
      );

      return tx.trip.findUnique({
        where: { id },
        include: {
          driver: {
            include: {
              user: {
                select: { id: true, name: true, phone: true },
              },
            },
          },
          vehicle: true,
        },
      });
    });
  }

  async approve(id: string, user: AuthUser) {
    if (user.role !== UserRole.SUPER_ADMIN && user.role !== UserRole.MANAGER) {
      throw new ForbiddenException('Only managers can approve trips');
    }

    const trip = await this.prisma.trip.findUnique({
      where: { id },
      include: {
        driver: { include: { user: { select: { id: true, name: true } } } },
        expenses: { select: { status: true } },
        fuelEntries: { select: { status: true } },
      },
    });

    if (!trip) throw new NotFoundException('Trip not found');
    if (trip.status !== TripStatus.COMPLETED) {
      throw new ConflictException('Only completed trips can be approved');
    }

    const pendingExpenses = trip.expenses.filter(
      (e) => e.status === 'PENDING',
    ).length;
    const pendingFuel = trip.fuelEntries.filter(
      (f) => f.status === 'PENDING',
    ).length;

    return this.prisma.$transaction(async (tx) => {
      await tx.trip.update({ where: { id }, data: { status: TripStatus.APPROVED } });

      // Notify the driver
      await tx.notification.create({
        data: {
          userId: trip.driver.user.id,
          title: 'Trip approved',
          body: `Your trip ${trip.tripNumber} has been approved.${
            pendingExpenses + pendingFuel > 0
              ? ` Note: ${pendingExpenses + pendingFuel} expense/fuel item(s) still pending review.`
              : ''
          }`,
          type: NotificationType.TRIP_APPROVED,
          data: { tripId: id },
        },
      });

      return tx.trip.findUnique({ where: { id } });
    });
  }

  async createOdometerPhotoUploadUrl(
    id: string,
    dto: OdometerPhotoUploadDto,
    user: AuthUser,
  ) {
    const trip = await this.assertTripAccess(id, user);

    if (dto.phase === 'start' && trip.status !== TripStatus.CREATED) {
      throw new ConflictException(
        'Start odometer photos can only be uploaded before the trip starts',
      );
    }

    if (dto.phase === 'end' && trip.status !== TripStatus.IN_PROGRESS) {
      throw new ConflictException(
        'End odometer photos can only be uploaded during an active trip',
      );
    }

    return this.storage.createTripOdometerUploadUrl(
      user.id,
      trip.id,
      dto.phase,
      dto.contentType,
      dto.sizeBytes,
    );
  }

  async getOdometerPhotoUrl(
    id: string,
    phase: 'start' | 'end',
    user: AuthUser,
  ) {
    const trip = await this.assertTripAccess(id, user);
    const key =
      phase === 'start' ? trip.startOdometerPhotoKey : trip.endOdometerPhotoKey;

    if (!key) {
      throw new NotFoundException('Odometer photo not found');
    }

    return {
      url: await this.storage.createTripOdometerDownloadUrl(key),
      expiresIn: 300,
    };
  }

  async syncGps(id: string, dto: SyncGpsDto, user: AuthUser) {
    const trip = await this.assertTripAccess(id, user);

    if (trip.status !== TripStatus.IN_PROGRESS) {
      throw new ConflictException(
        'GPS updates are accepted only for in-progress trips',
      );
    }

    if (!this.isManager(user)) {
      const driverId = await this.getDriverProfileId(user);
      if (driverId !== trip.driverId) {
        throw new ForbiddenException('You cannot upload GPS for this trip');
      }
    }

    const uniqueEvents = new Map(
      dto.locations.map((point) => [point.clientEventId, point]),
    );

    const points = [...uniqueEvents.values()];

    const inserted = await this.prisma.gPSLocation.createManyAndReturn({
      data: points.map((point) => ({
        clientEventId: point.clientEventId,
        tripId: id,
        driverId: trip.driverId,
        latitude: point.latitude,
        longitude: point.longitude,
        recordedAt: new Date(point.recordedAt),
        ...(point.accuracyMeters !== undefined
          ? { accuracyMeters: point.accuracyMeters }
          : {}),
        ...(point.speedKph !== undefined ? { speedKph: point.speedKph } : {}),
        ...(point.heading !== undefined ? { heading: point.heading } : {}),
      })),
      skipDuplicates: true,
    });

    for (const location of inserted) {
      this.trackingGateway.broadcastLocation(id, location);
    }

    return {
      tripId: id,
      received: dto.locations.length,
      inserted: inserted.length,
      duplicatesSkipped: dto.locations.length - inserted.length,
    };
  }

  async getGps(id: string, user: AuthUser) {
    await this.assertTripAccess(id, user);

    return this.prisma.gPSLocation.findMany({
      where: { tripId: id },
      orderBy: { recordedAt: 'asc' },
    });
  }

  private async assertPartyTripAccess(tripId: string, user: AuthUser) {
    if (user.role === UserRole.VENDOR) {
      const vendorId = await this.vendors.resolveVendorId(user);
      const trip = await this.prisma.trip.findFirst({
        where: { id: tripId, vendorId },
        select: { id: true, status: true, podDocKey: true },
      });
      if (!trip) throw new NotFoundException('Trip not found');
      return trip;
    }

    if (!this.isManager(user)) {
      throw new ForbiddenException('Not allowed to access trip documents');
    }

    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      select: { id: true, status: true, podDocKey: true },
    });
    if (!trip) throw new NotFoundException('Trip not found');
    return trip;
  }

  async getPartyTrip(tripId: string, user: AuthUser) {
    await this.assertPartyTripAccess(tripId, user);
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      include: TRIP_INCLUDE,
    });
    if (!trip) return null;
    const settlement = await computeTripSettlement(this.prisma, tripId);
    return {
      ...trip,
      payable: settlement?.payable ?? 0,
      paid: settlement?.paid ?? 0,
      balance: settlement?.balance ?? 0,
      paymentStatus: settlement?.paymentStatus ?? 'PAYMENT_PENDING',
    };
  }

  async updateLr(tripId: string, dto: UpdateTripLrDto, user: AuthUser) {
    const trip = await this.assertPartyTripAccess(tripId, user);

    if (trip.status === TripStatus.APPROVED) {
      throw new ConflictException('LR cannot be changed after the trip is settled');
    }

    try {
      return await this.prisma.trip.update({
        where: { id: tripId },
        data: {
          ...(dto.lrNumber !== undefined ? { lrNumber: dto.lrNumber } : {}),
          ...(dto.lrDetails !== undefined
            ? { lrDetails: dto.lrDetails as unknown as Prisma.InputJsonValue }
            : {}),
          ...(user.role === UserRole.VENDOR
            ? { lrSubmittedAt: new Date(), lrConfirmedAt: null }
            : {}),
        },
        include: TRIP_INCLUDE,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('This LR number is already used by another trip');
      }
      throw error;
    }
  }

  async uploadPod(
    tripId: string,
    file: { buffer: Buffer; mimetype: string; size: number },
    user: AuthUser,
  ) {
    await this.assertPartyTripAccess(tripId, user);
    const key = await this.storage.putTripPod(tripId, user.id, file);

    return this.prisma.trip.update({
      where: { id: tripId },
      data: {
        podDocKey: key,
        ...(user.role === UserRole.VENDOR
          ? { podSubmittedAt: new Date(), podConfirmedAt: null }
          : {}),
      },
      include: TRIP_INCLUDE,
    });
  }

  async getPodDownloadUrl(tripId: string, user: AuthUser) {
    const trip = await this.assertPartyTripAccess(tripId, user);
    if (!trip.podDocKey) {
      throw new NotFoundException('POD has not been uploaded yet');
    }
    return { url: await this.storage.createObjectDownloadUrl(trip.podDocKey, 300) };
  }

  async getSettlement(tripId: string, user: AuthUser) {
    await this.assertPartyTripAccess(tripId, user);
    const settlement = await computeTripSettlement(this.prisma, tripId);
    if (!settlement) throw new NotFoundException('Trip not found');
    return settlement;
  }

  async confirmDocument(tripId: string, dto: ConfirmTripDocumentDto, user: AuthUser) {
    if (!this.isManager(user)) {
      throw new ForbiddenException('Only managers can confirm vendor documents');
    }
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      select: { lrSubmittedAt: true, podSubmittedAt: true },
    });
    if (!trip) throw new NotFoundException('Trip not found');

    if (dto.target === 'LR') {
      if (!trip.lrSubmittedAt) throw new ConflictException('LR has not been submitted yet');
      await this.prisma.trip.update({ where: { id: tripId }, data: { lrConfirmedAt: new Date() } });
    } else {
      if (!trip.podSubmittedAt) throw new ConflictException('POD has not been submitted yet');
      await this.prisma.trip.update({ where: { id: tripId }, data: { podConfirmedAt: new Date() } });
    }
    return this.prisma.trip.findUnique({ where: { id: tripId }, include: TRIP_INCLUDE });
  }

  async listClaims(tripId: string, user: AuthUser) {
    await this.assertPartyTripAccess(tripId, user);
    return this.prisma.tripClaim.findMany({
      where: { tripId },
      orderBy: { createdAt: 'desc' },
      include: { createdBy: { select: { name: true } }, reviewedBy: { select: { name: true } } },
    });
  }

  async createClaim(tripId: string, dto: CreateTripClaimDto, user: AuthUser) {
    if (user.role !== UserRole.VENDOR) {
      throw new ForbiddenException('Only vendors can raise claims');
    }
    const trip = await this.assertPartyTripAccess(tripId, user);
    if (trip.status === TripStatus.APPROVED || trip.status === TripStatus.CANCELLED) {
      throw new ConflictException('Claims cannot be raised on a settled or cancelled trip');
    }

    return this.prisma.tripClaim.create({
      data: {
        tripId,
        createdById: user.id,
        type: dto.type,
        amount: dto.amount,
        description: dto.description?.trim() || null,
      },
      include: { createdBy: { select: { name: true } }, reviewedBy: { select: { name: true } } },
    });
  }

  async reviewClaim(tripId: string, claimId: string, dto: ReviewTripClaimDto, user: AuthUser) {
    if (!this.isManager(user)) {
      throw new ForbiddenException('Only managers can review claims');
    }
    const claim = await this.prisma.tripClaim.findFirst({ where: { id: claimId, tripId } });
    if (!claim) throw new NotFoundException('Claim not found');
    if (claim.status !== 'PENDING') {
      throw new ConflictException('This claim has already been reviewed');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.tripClaim.update({
        where: { id: claimId },
        data: {
          status: dto.status,
          reviewNote: dto.reviewNote?.trim() || null,
          reviewedById: user.id,
          reviewedAt: new Date(),
        },
        include: { createdBy: { select: { name: true } }, reviewedBy: { select: { name: true } } },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: dto.status === 'APPROVED' ? 'TRIP_CLAIM_APPROVED' : 'TRIP_CLAIM_REJECTED',
          entityType: 'TripClaim',
          entityId: claimId,
          metadata: { tripId, amount: claim.amount.toString(), type: claim.type },
        },
      });
      return updated;
    });
  }

  async createCharge(tripId: string, dto: CreateTripChargeDto, user: AuthUser) {
    if (!this.isManager(user)) {
      throw new ForbiddenException('Only managers can add additional charges');
    }
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId }, select: { status: true } });
    if (!trip) throw new NotFoundException('Trip not found');
    if (trip.status === TripStatus.APPROVED || trip.status === TripStatus.CANCELLED) {
      throw new ConflictException('Charges cannot be added to a settled or cancelled trip');
    }

    return this.prisma.$transaction(async (tx) => {
      const charge = await tx.tripCharge.create({
        data: {
          tripId,
          createdById: user.id,
          type: dto.type,
          amount: dto.amount,
          description: dto.description?.trim() || null,
          chargedOn: dto.chargedOn ? new Date(dto.chargedOn) : new Date(),
        },
        include: { createdBy: { select: { name: true } } },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'TRIP_CHARGE_ADDED',
          entityType: 'TripCharge',
          entityId: charge.id,
          metadata: { tripId, type: dto.type, amount: dto.amount },
        },
      });
      return charge;
    });
  }

  async getLedger(tripId: string, user: AuthUser) {
    await this.assertPartyTripAccess(tripId, user);
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      select: {
        lrSubmittedAt: true,
        lrConfirmedAt: true,
        podSubmittedAt: true,
        podConfirmedAt: true,
        charges: { select: { id: true, type: true, amount: true, description: true, chargedOn: true, createdAt: true, createdBy: { select: { name: true } } } },
        claims: {
          select: {
            id: true, type: true, amount: true, status: true, reviewNote: true, createdAt: true, reviewedAt: true,
            createdBy: { select: { name: true } },
            reviewedBy: { select: { name: true } },
          },
        },
        supplierPayments: { select: { id: true, amount: true, method: true, reference: true, paidAt: true, createdById: true } },
      },
    });
    if (!trip) throw new NotFoundException('Trip not found');

    const payerIds = [...new Set(trip.supplierPayments.map((p) => p.createdById))];
    const payers = payerIds.length
      ? await this.prisma.user.findMany({ where: { id: { in: payerIds } }, select: { id: true, name: true } })
      : [];
    const payerName = new Map(payers.map((u) => [u.id, u.name]));

    type LedgerEntry = {
      at: Date;
      kind: string;
      title: string;
      amount: number | null;
      by: string | null;
      note: string | null;
    };
    const entries: LedgerEntry[] = [];

    if (trip.lrSubmittedAt) entries.push({ at: trip.lrSubmittedAt, kind: 'LR_SUBMITTED', title: 'LR submitted', amount: null, by: null, note: null });
    if (trip.lrConfirmedAt) entries.push({ at: trip.lrConfirmedAt, kind: 'LR_VERIFIED', title: 'LR verified by DelMoc', amount: null, by: null, note: null });
    if (trip.podSubmittedAt) entries.push({ at: trip.podSubmittedAt, kind: 'POD_UPLOADED', title: 'POD uploaded', amount: null, by: null, note: null });
    if (trip.podConfirmedAt) entries.push({ at: trip.podConfirmedAt, kind: 'POD_VERIFIED', title: 'POD verified by DelMoc', amount: null, by: null, note: null });

    for (const c of trip.charges) {
      entries.push({
        at: c.createdAt,
        kind: 'CHARGE_ADDED',
        title: `Additional charge · ${c.type.charAt(0) + c.type.slice(1).toLowerCase()}`,
        amount: Number(c.amount),
        by: c.createdBy.name,
        note: c.description,
      });
    }
    for (const c of trip.claims) {
      entries.push({
        at: c.createdAt,
        kind: 'CLAIM_RAISED',
        title: `Claim raised · ${c.type.replaceAll('_', ' ').toLowerCase()}`,
        amount: Number(c.amount),
        by: c.createdBy.name,
        note: null,
      });
      if (c.reviewedAt && c.status !== 'PENDING') {
        entries.push({
          at: c.reviewedAt,
          kind: c.status === 'APPROVED' ? 'CLAIM_APPROVED' : 'CLAIM_REJECTED',
          title: `Claim ${c.status === 'APPROVED' ? 'approved' : 'rejected'}`,
          amount: Number(c.amount),
          by: c.reviewedBy?.name ?? null,
          note: c.reviewNote,
        });
      }
    }
    for (const p of trip.supplierPayments) {
      entries.push({
        at: p.paidAt,
        kind: 'PAYMENT',
        title: `Payment · ${p.method.replaceAll('_', ' ').toLowerCase()}`,
        amount: Number(p.amount),
        by: payerName.get(p.createdById) ?? null,
        note: p.reference,
      });
    }

    return entries.sort((a, b) => b.at.getTime() - a.at.getTime());
  }
}
