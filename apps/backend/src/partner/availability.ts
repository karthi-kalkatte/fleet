import { BookingStatus, Prisma, TripStatus, VehicleStatus } from '../generated/prisma/client.js';

const BUSY_TRIP_STATUSES: TripStatus[] = [TripStatus.CREATED, TripStatus.IN_PROGRESS];
const BUSY_BOOKING_STATUSES: BookingStatus[] = [BookingStatus.SCHEDULED, BookingStatus.IN_TRANSIT];

export function availableVehicleWhere(locationId?: string): Prisma.VehicleWhereInput {
  return {
    status: VehicleStatus.ACTIVE,
    ...(locationId && { locationId }),
    trips: { none: { status: { in: BUSY_TRIP_STATUSES } } },
    bookings: { none: { status: { in: BUSY_BOOKING_STATUSES } } },
  };
}

export function openRouteWhere(locationId?: string): Prisma.BookingWhereInput {
  return {
    status: BookingStatus.REQUESTED,
    vehicleId: null,
    ...(locationId && { originLocationId: locationId }),
  };
}
