import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { availableVehicleWhere, openRouteWhere } from './availability.js';

@Injectable()
export class PartnerService {
  constructor(private readonly prisma: PrismaService) {}

  availableVehicles(locationId?: string) {
    return this.prisma.vehicle.findMany({
      where: availableVehicleWhere(locationId),
      select: {
        id: true,
        registrationNumber: true,
        make: true,
        model: true,
        year: true,
        capacityKg: true,
        location: { select: { id: true, name: true } },
      },
      orderBy: { registrationNumber: 'asc' },
    });
  }

  openRoutes(locationId?: string) {
    return this.prisma.booking.findMany({
      where: openRouteWhere(locationId),
      select: {
        id: true,
        bookingNumber: true,
        pickupLocation: true,
        dropLocation: true,
        material: true,
        weightKg: true,
        scheduledStart: true,
        scheduledEnd: true,
      },
      orderBy: { scheduledStart: 'asc' },
    });
  }
}
