import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  BookingStatus,
  DriverStatus,
  NotificationType,
  Prisma,
  TripStatus,
  VehicleStatus,
} from '../generated/prisma/client.js';
import type { AuthUser } from '../common/roles.js';
import { createWithNumber } from '../common/numbering.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  AssignBookingDto,
  BookingQueryDto,
  CreateBookingDto,
  UpdateBookingDto,
} from './dto/booking.dto.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const OPEN_STATUSES: BookingStatus[] = [
  BookingStatus.REQUESTED,
  BookingStatus.SCHEDULED,
  BookingStatus.IN_TRANSIT,
];

const bookingInclude = {
  customer: { select: { id: true, name: true } },
  vehicle: { select: { id: true, registrationNumber: true, make: true, model: true } },
  driver: { select: { id: true, user: { select: { name: true } } } },
  trip: { select: { id: true, tripNumber: true, status: true } },
} satisfies Prisma.BookingInclude;

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Keep booking status in step with the trip that fulfils it. */
  private async syncFromTrips() {
    await this.prisma.booking.updateMany({
      where: {
        status: BookingStatus.SCHEDULED,
        trip: { status: TripStatus.IN_PROGRESS },
      },
      data: { status: BookingStatus.IN_TRANSIT },
    });
    await this.prisma.booking.updateMany({
      where: {
        status: { in: [BookingStatus.SCHEDULED, BookingStatus.IN_TRANSIT] },
        trip: { status: TripStatus.COMPLETED },
      },
      data: { status: BookingStatus.DELIVERED },
    });
  }

  async findAll(query: BookingQueryDto) {
    await this.syncFromTrips();
    return this.prisma.booking.findMany({
      where: {
        ...(query.status && { status: query.status }),
        ...(query.customerId && { customerId: query.customerId }),
        ...((query.from || query.to) && {
          scheduledStart: {
            ...(query.from && { gte: query.from }),
            ...(query.to && { lte: query.to }),
          },
        }),
      },
      include: bookingInclude,
      orderBy: { scheduledStart: 'desc' },
      take: 500,
    });
  }

  async findOne(id: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: bookingInclude,
    });
    if (!booking) throw new NotFoundException('Booking not found');
    return booking;
  }

  /** Vehicles with the bookings overlapping the requested window. */
  async schedule(query: BookingQueryDto) {
    await this.syncFromTrips();
    const from = query.from ?? new Date(Date.now() - DAY_MS);
    const to = query.to ?? new Date(Date.now() + 13 * DAY_MS);

    const [vehicles, bookings] = await Promise.all([
      this.prisma.vehicle.findMany({
        orderBy: { registrationNumber: 'asc' },
        select: {
          id: true,
          registrationNumber: true,
          make: true,
          model: true,
          status: true,
        },
      }),
      this.prisma.booking.findMany({
        where: {
          status: { notIn: [BookingStatus.CANCELLED] },
          scheduledStart: { lte: to },
        },
        include: bookingInclude,
        orderBy: { scheduledStart: 'asc' },
      }),
    ]);

    const overlapping = bookings.filter(
      (b) => this.endOf(b) >= from.getTime() && b.scheduledStart <= to,
    );

    return {
      from,
      to,
      vehicles,
      assigned: overlapping.filter((b) => b.vehicleId),
      unassigned: overlapping.filter(
        (b) => !b.vehicleId && OPEN_STATUSES.includes(b.status),
      ),
    };
  }

  private endOf(booking: { scheduledStart: Date; scheduledEnd: Date | null }) {
    return (booking.scheduledEnd ?? new Date(booking.scheduledStart.getTime() + DAY_MS)).getTime();
  }

  /** Throws when the vehicle or driver is already booked in the window. */
  private async assertAvailable(
    resource: { vehicleId?: string; driverId?: string },
    start: Date,
    end: Date | null,
    excludeBookingId?: string,
  ) {
    const endMs = (end ?? new Date(start.getTime() + DAY_MS)).getTime();
    const candidates = await this.prisma.booking.findMany({
      where: {
        id: excludeBookingId ? { not: excludeBookingId } : undefined,
        status: { in: OPEN_STATUSES },
        scheduledStart: { lt: new Date(endMs) },
        OR: [
          ...(resource.vehicleId ? [{ vehicleId: resource.vehicleId }] : []),
          ...(resource.driverId ? [{ driverId: resource.driverId }] : []),
        ],
      },
      select: {
        bookingNumber: true,
        vehicleId: true,
        driverId: true,
        scheduledStart: true,
        scheduledEnd: true,
      },
    });

    const clash = candidates.find((c) => this.endOf(c) > start.getTime());
    if (clash) {
      const what = clash.vehicleId === resource.vehicleId ? 'Vehicle' : 'Driver';
      throw new ConflictException(
        `${what} is already booked for that window (${clash.bookingNumber})`,
      );
    }
  }

  async create(dto: CreateBookingDto, user: AuthUser) {
    if (dto.scheduledEnd && dto.scheduledEnd <= dto.scheduledStart) {
      throw new BadRequestException('End must be after the start');
    }
    const customer = await this.prisma.customer.findUnique({
      where: { id: dto.customerId },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    if (dto.vehicleId || dto.driverId) {
      await this.assertAvailable(
        { vehicleId: dto.vehicleId, driverId: dto.driverId },
        dto.scheduledStart,
        dto.scheduledEnd ?? null,
      );
    }

    return createWithNumber(
      'BK',
      async (like) =>
        (
          await this.prisma.booking.findFirst({
            where: { bookingNumber: { startsWith: like } },
            orderBy: { bookingNumber: 'desc' },
            select: { bookingNumber: true },
          })
        )?.bookingNumber ?? null,
      (bookingNumber) =>
        this.prisma.booking.create({
          data: {
            ...dto,
            bookingNumber,
            createdById: user.id,
            status:
              dto.vehicleId && dto.driverId
                ? BookingStatus.SCHEDULED
                : BookingStatus.REQUESTED,
          },
          include: bookingInclude,
        }),
    );
  }

  async update(id: string, dto: UpdateBookingDto) {
    const booking = await this.findOne(id);
    if (!OPEN_STATUSES.includes(booking.status)) {
      throw new ConflictException('Only open bookings can be edited');
    }
    const start = dto.scheduledStart ?? booking.scheduledStart;
    const end = dto.scheduledEnd ?? booking.scheduledEnd;
    if (end && end <= start) throw new BadRequestException('End must be after the start');

    const vehicleId = dto.vehicleId ?? booking.vehicleId ?? undefined;
    const driverId = dto.driverId ?? booking.driverId ?? undefined;
    if (vehicleId || driverId) {
      await this.assertAvailable({ vehicleId, driverId }, start, end, id);
    }

    return this.prisma.booking.update({
      where: { id },
      data: dto,
      include: bookingInclude,
    });
  }

  async assign(id: string, dto: AssignBookingDto) {
    const booking = await this.findOne(id);
    if (!OPEN_STATUSES.includes(booking.status)) {
      throw new ConflictException('Only open bookings can be assigned');
    }

    const [vehicle, driver] = await Promise.all([
      this.prisma.vehicle.findUnique({ where: { id: dto.vehicleId } }),
      this.prisma.driverProfile.findUnique({
        where: { id: dto.driverId },
        include: { user: { select: { status: true } } },
      }),
    ]);
    if (!vehicle || vehicle.status !== VehicleStatus.ACTIVE) {
      throw new BadRequestException('Vehicle is not available');
    }
    if (!driver || driver.status !== DriverStatus.ACTIVE || driver.user.status !== 'ACTIVE') {
      throw new BadRequestException('Driver is not active');
    }

    await this.assertAvailable(dto, booking.scheduledStart, booking.scheduledEnd, id);

    return this.prisma.booking.update({
      where: { id },
      data: {
        vehicleId: dto.vehicleId,
        driverId: dto.driverId,
        status: booking.status === BookingStatus.REQUESTED ? BookingStatus.SCHEDULED : booking.status,
      },
      include: bookingInclude,
    });
  }

  async cancel(id: string) {
    const booking = await this.findOne(id);
    if (!OPEN_STATUSES.includes(booking.status)) {
      throw new ConflictException('Only open bookings can be cancelled');
    }
    if (booking.trip && booking.trip.status === TripStatus.IN_PROGRESS) {
      throw new ConflictException('Cannot cancel while the trip is in progress');
    }
    return this.prisma.booking.update({
      where: { id },
      data: { status: BookingStatus.CANCELLED },
      include: bookingInclude,
    });
  }

  /** Turns a scheduled booking into a driver-visible trip. */
  async createTrip(id: string, user: AuthUser) {
    const booking = await this.findOne(id);
    if (booking.tripId) throw new ConflictException('A trip already exists for this booking');
    if (!booking.vehicleId || !booking.driverId) {
      throw new BadRequestException('Assign a vehicle and driver first');
    }
    if (!OPEN_STATUSES.includes(booking.status)) {
      throw new ConflictException('Only open bookings can start a trip');
    }
    const vehicleId = booking.vehicleId;
    const driverId = booking.driverId;

    return this.prisma.$transaction(async (tx) => {
      const active = await tx.trip.findFirst({
        where: {
          status: { in: [TripStatus.CREATED, TripStatus.IN_PROGRESS] },
          OR: [{ driverId }, { vehicleId }],
        },
        select: { tripNumber: true },
      });
      if (active) {
        throw new ConflictException(
          `Driver or vehicle already has an active trip (${active.tripNumber})`,
        );
      }

      const driver = await tx.driverProfile.findUniqueOrThrow({
        where: { id: driverId },
        select: { userId: true },
      });
      const tripNumber = `FT-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`;

      const trip = await tx.trip.create({
        data: {
          tripNumber,
          driverId,
          vehicleId,
          createdById: user.id,
          startLocation: booking.pickupLocation,
          endLocation: booking.dropLocation,
          estimatedRevenue: booking.freightAmount,
          notes: `Booking ${booking.bookingNumber} · ${booking.customer.name}`,
        },
      });

      await tx.booking.update({
        where: { id },
        data: { tripId: trip.id, status: BookingStatus.SCHEDULED },
      });

      await tx.notification.create({
        data: {
          userId: driver.userId,
          title: 'New trip assigned',
          body: `${tripNumber}: ${booking.pickupLocation} to ${booking.dropLocation}`,
          type: NotificationType.TRIP_ASSIGNED,
          data: { tripId: trip.id },
        },
      });

      return { tripId: trip.id, tripNumber };
    });
  }
}
