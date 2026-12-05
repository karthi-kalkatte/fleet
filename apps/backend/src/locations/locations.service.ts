import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { BookingStatus } from '../generated/prisma/client.js';
import { CreateLocationDto } from './dto/create-location.dto.js';

const assignableRouteStatuses: BookingStatus[] = [BookingStatus.REQUESTED, BookingStatus.SCHEDULED];

const vehicleSummary = { id: true, registrationNumber: true, make: true, model: true, status: true } as const;
const routeSummary = {
  id: true,
  bookingNumber: true,
  pickupLocation: true,
  dropLocation: true,
  scheduledStart: true,
  status: true,
} as const;

@Injectable()
export class LocationsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.location.findMany({ orderBy: { name: 'asc' } });
  }

  async create(dto: CreateLocationDto) {
    const name = dto.name.trim();
    const existing = await this.prisma.location.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
    if (existing) throw new ConflictException('A location with this name already exists');
    return this.prisma.location.create({ data: { name } });
  }

  async remove(id: string) {
    const location = await this.prisma.location.findUnique({ where: { id } });
    if (!location) throw new NotFoundException('Location not found');
    return this.prisma.location.delete({ where: { id } });
  }

  async assignments(locationId: string) {
    await this.requireLocation(locationId);
    const [vehicles, routes] = await Promise.all([
      this.prisma.vehicle.findMany({
        where: { locationId },
        select: vehicleSummary,
        orderBy: { registrationNumber: 'asc' },
      }),
      this.prisma.booking.findMany({
        where: { originLocationId: locationId },
        select: routeSummary,
        orderBy: { scheduledStart: 'asc' },
      }),
    ]);
    return { vehicles, routes };
  }

  async unassigned() {
    const [vehicles, routes] = await Promise.all([
      this.prisma.vehicle.findMany({
        where: { locationId: null },
        select: vehicleSummary,
        orderBy: { registrationNumber: 'asc' },
      }),
      this.prisma.booking.findMany({
        where: { originLocationId: null, status: { in: assignableRouteStatuses } },
        select: routeSummary,
        orderBy: { scheduledStart: 'asc' },
      }),
    ]);
    return { vehicles, routes };
  }

  async assignVehicle(locationId: string, vehicleId: string) {
    await this.requireLocation(locationId);
    const vehicle = await this.prisma.vehicle.findUnique({ where: { id: vehicleId }, select: { id: true, locationId: true } });
    if (!vehicle) throw new NotFoundException('Vehicle not found');
    if (vehicle.locationId && vehicle.locationId !== locationId) {
      throw new ConflictException('Vehicle is already assigned to another location');
    }
    return this.prisma.vehicle.update({ where: { id: vehicleId }, data: { locationId }, select: vehicleSummary });
  }

  async unassignVehicle(locationId: string, vehicleId: string) {
    await this.requireLocation(locationId);
    const result = await this.prisma.vehicle.updateMany({
      where: { id: vehicleId, locationId },
      data: { locationId: null },
    });
    if (result.count === 0) throw new NotFoundException('Vehicle is not assigned to this location');
  }

  async assignRoute(locationId: string, bookingId: string) {
    await this.requireLocation(locationId);
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { id: true, originLocationId: true },
    });
    if (!booking) throw new NotFoundException('Route not found');
    if (booking.originLocationId && booking.originLocationId !== locationId) {
      throw new ConflictException('Route is already assigned to another location');
    }
    return this.prisma.booking.update({ where: { id: bookingId }, data: { originLocationId: locationId }, select: routeSummary });
  }

  async unassignRoute(locationId: string, bookingId: string) {
    await this.requireLocation(locationId);
    const result = await this.prisma.booking.updateMany({
      where: { id: bookingId, originLocationId: locationId },
      data: { originLocationId: null },
    });
    if (result.count === 0) throw new NotFoundException('Route is not assigned to this location');
  }

  private async requireLocation(id: string) {
    const location = await this.prisma.location.findUnique({ where: { id }, select: { id: true } });
    if (!location) throw new NotFoundException('Location not found');
  }
}
