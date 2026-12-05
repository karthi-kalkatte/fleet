import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import {
  DriverStatus,
  ExpenseStatus,
  FuelEntryStatus,
  TripStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getDriverSummary(userId: string) {
    const driver = await this.prisma.driverProfile.findUnique({
      where: { userId },
      select: { id: true, status: true },
    });
    if (!driver || driver.status !== DriverStatus.ACTIVE) {
      throw new ForbiddenException('An active driver profile is required');
    }

    // Only APPROVED trips count toward performance; COMPLETED = pending admin review
    const completedTripWhere = {
      driverId: driver.id,
      status: TripStatus.APPROVED,
    };
    const [completedTrips, approvedExpenses, fuelByTrip] = await Promise.all([
      this.prisma.trip.aggregate({
        where: completedTripWhere,
        _count: { _all: true },
        _sum: { totalDistanceKm: true },
      }),
      this.prisma.expense.aggregate({
        where: {
          submittedById: userId,
          status: ExpenseStatus.APPROVED,
          trip: completedTripWhere,
        },
        _sum: { amount: true },
      }),
      this.prisma.fuelEntry.groupBy({
        by: ['tripId'],
        where: {
          driverId: driver.id,
          submittedById: userId,
          status: FuelEntryStatus.APPROVED,
          trip: completedTripWhere,
        },
        _sum: { totalCost: true, volumeLiters: true },
      }),
    ]);

    const fuelTrips = fuelByTrip.length
      ? await this.prisma.trip.findMany({
          where: { id: { in: fuelByTrip.map((entry) => entry.tripId) } },
          select: {
            id: true,
            tripNumber: true,
            totalDistanceKm: true,
            completedAt: true,
            createdAt: true,
          },
        })
      : [];
    const fuelCost = fuelByTrip.reduce(
      (sum, entry) => sum + Number(entry._sum.totalCost ?? 0),
      0,
    );
    const fuelLiters = fuelByTrip.reduce(
      (sum, entry) => sum + Number(entry._sum.volumeLiters ?? 0),
      0,
    );
    const fuelDistance = fuelTrips.reduce(
      (sum, trip) => sum + Number(trip.totalDistanceKm ?? 0),
      0,
    );
    const latestFuelTrip = [...fuelTrips].sort(
      (a, b) =>
        (b.completedAt?.getTime() ?? b.createdAt.getTime()) -
        (a.completedAt?.getTime() ?? a.createdAt.getTime()),
    )[0];
    const latestFuelTripLiters = latestFuelTrip
      ? Number(
          fuelByTrip.find((entry) => entry.tripId === latestFuelTrip.id)?._sum
            .volumeLiters ?? 0,
        )
      : 0;
    const latestFuelTripDistance = Number(
      latestFuelTrip?.totalDistanceKm ?? 0,
    );
    const completedCount = completedTrips._count._all;

    return {
      completedTrips: completedCount,
      distanceKm: Number(completedTrips._sum.totalDistanceKm ?? 0),
      approvedExpensePerTrip:
        completedCount > 0
          ? Number(approvedExpenses._sum.amount ?? 0) / completedCount
          : null,
      fuelPurchaseCostPerKm:
        fuelDistance > 0 ? fuelCost / fuelDistance : null,
      fuelEfficiencyKmPerLiter:
        fuelLiters > 0
          ? Math.round((fuelDistance / fuelLiters) * 100) / 100
          : null,
      latestFuelTrip: latestFuelTrip
        ? {
            tripNumber: latestFuelTrip.tripNumber,
            distanceKm: latestFuelTripDistance,
            fuelLiters: latestFuelTripLiters,
            kmPerLiter:
              latestFuelTripDistance > 0 && latestFuelTripLiters > 0
                ? Math.round(
                    (latestFuelTripDistance / latestFuelTripLiters) * 100,
                  ) / 100
                : null,
          }
        : null,
    };
  }

  private getDateRange(from?: string, to?: string) {
    const range: { gte?: Date; lte?: Date } = {};

    if (from) {
      const start = new Date(from);
      if (Number.isNaN(start.getTime())) {
        throw new BadRequestException('Invalid from date');
      }
      range.gte = start;
    }

    if (to) {
      const end = new Date(to);
      if (Number.isNaN(end.getTime())) {
        throw new BadRequestException('Invalid to date');
      }

      // Date-only filters include the entire selected day.
      if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
        end.setHours(23, 59, 59, 999);
      }

      range.lte = end;
    }

    if (range.gte && range.lte && range.gte > range.lte) {
      throw new BadRequestException('"from" must be before or equal to "to"');
    }

    return Object.keys(range).length ? range : undefined;
  }

  async getSummary(from?: string, to?: string) {
    const dateRange = this.getDateRange(from, to);
    const tripWhere = dateRange ? { createdAt: dateRange } : {};
    const expenseWhere = dateRange ? { createdAt: dateRange } : {};

    // Performance metrics only count APPROVED trips; COMPLETED = awaiting admin review
    const completedWhere = {
      ...tripWhere,
      status: TripStatus.APPROVED,
    };

    const [
      totalTrips,
      tripStatuses,
      completedDistance,
      totalExpenses,
      expenseStatuses,
      expenseCategories,
      activeDrivers,
      totalDrivers,
      activeVehicles,
      totalVehicles,
      driverTripGroups,
      driverTripStatusGroups,
      vehicleTripGroups,
      approvedExpenseGroups,
      fuelTripGroups,
      gpsTripGroups,
    ] = await Promise.all([
      this.prisma.trip.count({ where: tripWhere }),

      this.prisma.trip.groupBy({
        by: ['status'],
        where: tripWhere,
        _count: { _all: true },
      }),

      this.prisma.trip.aggregate({
        where: completedWhere,
        _sum: { totalDistanceKm: true },
      }),

      this.prisma.expense.aggregate({
        where: expenseWhere,
        _sum: { amount: true },
        _count: { _all: true },
      }),

      this.prisma.expense.groupBy({
        by: ['status'],
        where: expenseWhere,
        _sum: { amount: true },
        _count: { _all: true },
      }),

      this.prisma.expense.groupBy({
        by: ['category'],
        where: expenseWhere,
        _sum: { amount: true },
        _count: { _all: true },
        orderBy: { _sum: { amount: 'desc' } },
      }),

      this.prisma.driverProfile.count({
        where: { status: 'ACTIVE' },
      }),

      this.prisma.driverProfile.count(),

      this.prisma.vehicle.count({
        where: { status: 'ACTIVE' },
      }),

      this.prisma.vehicle.count(),

      this.prisma.trip.groupBy({
        by: ['driverId'],
        where: completedWhere,
        _count: { _all: true },
        _sum: { totalDistanceKm: true },
      }),

      this.prisma.trip.groupBy({
        by: ['driverId', 'status'],
        where: tripWhere,
        _count: { _all: true },
      }),

      this.prisma.trip.groupBy({
        by: ['vehicleId'],
        where: completedWhere,
        _count: { _all: true },
        _sum: { totalDistanceKm: true },
        orderBy: { _count: { vehicleId: 'desc' } },
      }),

      this.prisma.expense.groupBy({
        by: ['submittedById'],
        where: {
          status: ExpenseStatus.APPROVED,
          ...(dateRange ? { createdAt: dateRange } : {}),
          trip: completedWhere,
        },
        _sum: { amount: true },
      }),

      this.prisma.fuelEntry.groupBy({
        by: ['tripId'],
        where: {
          status: FuelEntryStatus.APPROVED,
          ...(dateRange ? { createdAt: dateRange } : {}),
          trip: completedWhere,
        },
        _sum: { totalCost: true },
      }),

      this.prisma.gPSLocation.groupBy({
        by: ['tripId'],
        where: { trip: completedWhere },
        _count: { _all: true },
      }),
    ]);

    const fuelTripIds = fuelTripGroups.map((item) => item.tripId);
    const gpsTripIds = gpsTripGroups.map((item) => item.tripId);
    const [drivers, vehicles, fuelTrips, gpsTrips] = await Promise.all([
      this.prisma.driverProfile.findMany({
        where: {
          id: { in: driverTripGroups.map((item) => item.driverId) },
        },
        select: {
          id: true,
          userId: true,
          employeeCode: true,
          user: { select: { name: true } },
        },
      }),

      this.prisma.vehicle.findMany({
        where: {
          id: { in: vehicleTripGroups.map((item) => item.vehicleId) },
        },
        select: {
          id: true,
          registrationNumber: true,
          make: true,
          model: true,
        },
      }),

      this.prisma.trip.findMany({
        where: { id: { in: fuelTripIds } },
        select: { id: true, driverId: true, totalDistanceKm: true },
      }),

      this.prisma.trip.findMany({
        where: { id: { in: gpsTripIds } },
        select: { id: true, driverId: true },
      }),
    ]);

    const driverMap = new Map(drivers.map((driver) => [driver.id, driver]));
    const vehicleMap = new Map(
      vehicles.map((vehicle) => [vehicle.id, vehicle]),
    );
    const driverByUserId = new Map(
      drivers.map((driver) => [driver.userId, driver.id]),
    );
    const tripById = new Map(fuelTrips.map((trip) => [trip.id, trip]));
    const gpsTripById = new Map(gpsTrips.map((trip) => [trip.id, trip]));
    const approvedExpenseByDriver = new Map<string, number>();
    for (const item of approvedExpenseGroups) {
      const driverId = driverByUserId.get(item.submittedById);
      if (driverId) {
        approvedExpenseByDriver.set(
          driverId,
          (approvedExpenseByDriver.get(driverId) ?? 0) +
            Number(item._sum.amount ?? 0),
        );
      }
    }

    const approvedFuelByDriver = new Map<
      string,
      { cost: number; distance: number }
    >();
    for (const item of fuelTripGroups) {
      const trip = tripById.get(item.tripId);
      if (!trip) continue;
      const current = approvedFuelByDriver.get(trip.driverId) ?? {
        cost: 0,
        distance: 0,
      };
      current.cost += Number(item._sum.totalCost ?? 0);
      current.distance += Number(trip.totalDistanceKm ?? 0);
      approvedFuelByDriver.set(trip.driverId, current);
    }

    const gpsPointsByDriver = new Map<string, number>();
    for (const item of gpsTripGroups) {
      const trip = gpsTripById.get(item.tripId);
      if (trip) {
        gpsPointsByDriver.set(
          trip.driverId,
          (gpsPointsByDriver.get(trip.driverId) ?? 0) + item._count._all,
        );
      }
    }

    const tripStatusByDriver = new Map<
      string,
      { completed: number; cancelled: number }
    >();
    for (const item of driverTripStatusGroups) {
      const current = tripStatusByDriver.get(item.driverId) ?? {
        completed: 0,
        cancelled: 0,
      };
      if (item.status === TripStatus.COMPLETED) {
        current.completed = item._count._all;
      } else if (item.status === TripStatus.CANCELLED) {
        current.cancelled = item._count._all;
      }
      tripStatusByDriver.set(item.driverId, current);
    }

    const tripCounts = Object.fromEntries(
      tripStatuses.map((item) => [item.status, item._count._all]),
    );

    const expenseCounts = Object.fromEntries(
      expenseStatuses.map((item) => [
        item.status,
        {
          count: item._count._all,
          amount: item._sum.amount ?? 0,
        },
      ]),
    );

    return {
      filters: {
        from: from ?? null,
        to: to ?? null,
      },

      trips: {
        total: totalTrips,
        created: tripCounts[TripStatus.CREATED] ?? 0,
        inProgress: tripCounts[TripStatus.IN_PROGRESS] ?? 0,
        completed: tripCounts[TripStatus.COMPLETED] ?? 0,
        cancelled: tripCounts[TripStatus.CANCELLED] ?? 0,
        completedDistanceKm: completedDistance._sum.totalDistanceKm ?? 0,
      },

      expenses: {
        totalCount: totalExpenses._count._all,
        totalAmount: totalExpenses._sum.amount ?? 0,
        pending: expenseCounts[ExpenseStatus.PENDING] ?? {
          count: 0,
          amount: 0,
        },
        approved: expenseCounts[ExpenseStatus.APPROVED] ?? {
          count: 0,
          amount: 0,
        },
        rejected: expenseCounts[ExpenseStatus.REJECTED] ?? {
          count: 0,
          amount: 0,
        },
        byCategory: expenseCategories.map((item) => ({
          category: item.category,
          count: item._count._all,
          amount: item._sum.amount ?? 0,
        })),
      },

      drivers: {
        total: totalDrivers,
        active: activeDrivers,
        performanceLimitations: [
          'On-time completion cannot be measured because trips have no scheduled arrival time.',
          'Safety incidents are not recorded in the current data model.',
          'Fuel mileage is vehicle-level and is not attributed to an individual driver.',
        ],
        completedTripPerformance: driverTripGroups
          .map((item) => {
            const driver = driverMap.get(item.driverId);
            const tripStatuses = tripStatusByDriver.get(item.driverId) ?? {
              completed: item._count._all,
              cancelled: 0,
            };
            const concludedTrips =
              tripStatuses.completed + tripStatuses.cancelled;
            const fuel = approvedFuelByDriver.get(item.driverId);
            return {
              driverId: item.driverId,
              name: driver?.user.name ?? 'Unknown driver',
              employeeCode: driver?.employeeCode ?? null,
              completedTrips: item._count._all,
              distanceKm: item._sum.totalDistanceKm ?? 0,
              completionRate:
                concludedTrips > 0
                  ? Math.round(
                      (tripStatuses.completed / concludedTrips) * 10000,
                    ) / 100
                  : null,
              approvedExpensePerCompletedTrip:
                item._count._all > 0
                  ? Math.round(
                      ((approvedExpenseByDriver.get(item.driverId) ?? 0) /
                        item._count._all) *
                        100,
                    ) / 100
                  : null,
              approvedFuelPurchaseCostPerKm:
                fuel && fuel.distance > 0
                  ? Math.round((fuel.cost / fuel.distance) * 100) / 100
                  : null,
              gpsPointsPerCompletedTrip:
                item._count._all > 0
                  ? Math.round(
                      ((gpsPointsByDriver.get(item.driverId) ?? 0) /
                        item._count._all) *
                        100,
                    ) / 100
                  : null,
            };
          })
          .sort((left, right) => left.name.localeCompare(right.name)),
      },

      vehicles: {
        total: totalVehicles,
        active: activeVehicles,
        completedTripUtilization: vehicleTripGroups.map((item) => {
          const vehicle = vehicleMap.get(item.vehicleId);
          return {
            vehicleId: item.vehicleId,
            registrationNumber:
              vehicle?.registrationNumber ?? 'Unknown vehicle',
            make: vehicle?.make ?? null,
            model: vehicle?.model ?? null,
            completedTrips: item._count._all,
            distanceKm: item._sum.totalDistanceKm ?? 0,
          };
        }),
      },
    };
  }
}
