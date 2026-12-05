import { Injectable, NotFoundException } from '@nestjs/common';
import {
  DriverStatus,
  MaintenanceStatus,
  TripStatus,
  NotificationType,
  UserRole,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  private async getActiveAlerts(user: AuthUser) {
    const now = new Date();
    const dueWithin = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const alerts: {
      id: string;
      title: string;
      body: string;
      severity: 'warning' | 'critical';
      href?: string;
    }[] = [];

    if (user.role === UserRole.DRIVER) {
      const driver = await this.prisma.driverProfile.findUnique({
        where: { userId: user.id },
        select: { id: true, licenseExpiry: true },
      });
      if (driver && driver.licenseExpiry <= dueWithin) {
        const expired = driver.licenseExpiry < now;
        alerts.push({
          id: `license:${driver.id}`,
          title: expired
            ? 'Driving licence expired'
            : 'Driving licence expiring',
          body: `Your driving licence expires on ${driver.licenseExpiry.toISOString().slice(0, 10)}.`,
          severity: expired ? 'critical' : 'warning',
          href: '/profile',
        });
      }
      return alerts;
    }

    if (user.role !== UserRole.SUPER_ADMIN && user.role !== UserRole.MANAGER) {
      return alerts;
    }

    const [drivers, maintenance, activeTrips] = await Promise.all([
      this.prisma.driverProfile.findMany({
        where: {
          status: DriverStatus.ACTIVE,
          licenseExpiry: { lte: dueWithin },
        },
        select: {
          id: true,
          licenseExpiry: true,
          user: { select: { name: true } },
        },
        orderBy: { licenseExpiry: 'asc' },
        take: 100,
      }),
      this.prisma.maintenanceRecord.findMany({
        where: {
          status: MaintenanceStatus.SCHEDULED,
          OR: [
            { scheduledAt: { lte: dueWithin } },
            { dueOdometer: { not: null } },
          ],
        },
        include: {
          vehicle: {
            select: { registrationNumber: true, currentOdometer: true },
          },
        },
        orderBy: { scheduledAt: 'asc' },
        take: 200,
      }),
      this.prisma.trip.findMany({
        where: { status: TripStatus.IN_PROGRESS },
        select: {
          id: true,
          tripNumber: true,
          startedAt: true,
          driver: { select: { user: { select: { name: true } } } },
          gpsLocations: {
            orderBy: { recordedAt: 'desc' },
            take: 1,
            select: { recordedAt: true },
          },
        },
      }),
    ]);

    for (const driver of drivers) {
      const expired = driver.licenseExpiry < now;
      alerts.push({
        id: `license:${driver.id}`,
        title: expired ? 'Driving licence expired' : 'Driving licence expiring',
        body: `${driver.user.name}'s licence expires on ${driver.licenseExpiry.toISOString().slice(0, 10)}.`,
        severity: expired ? 'critical' : 'warning',
        href: `/dashboard/drivers/${driver.id}`,
      });
    }

    for (const record of maintenance) {
      const dateDueSoon =
        record.scheduledAt !== null && record.scheduledAt <= dueWithin;
      const odometerDue =
        record.dueOdometer !== null &&
        Number(record.dueOdometer) <= Number(record.vehicle.currentOdometer);
      if (!dateDueSoon && !odometerDue) continue;

      const overdue =
        odometerDue ||
        (record.scheduledAt !== null && record.scheduledAt < now);
      alerts.push({
        id: `maintenance:${record.id}`,
        title: overdue
          ? 'Vehicle maintenance overdue'
          : 'Vehicle maintenance due soon',
        body: `${record.vehicle.registrationNumber}: ${record.title}${record.dueOdometer ? ` at ${record.dueOdometer.toString()} km` : ''}${record.scheduledAt ? ` by ${record.scheduledAt.toISOString().slice(0, 10)}` : ''}.`,
        severity: overdue ? 'critical' : 'warning',
        href: '/dashboard/maintenance',
      });
    }

    for (const trip of activeTrips) {
      const latest = trip.gpsLocations[0];
      const lastReportAt = latest?.recordedAt ?? trip.startedAt;
      if (
        !lastReportAt ||
        now.getTime() - lastReportAt.getTime() <= 5 * 60 * 1000
      ) {
        continue;
      }
      alerts.push({
        id: `gps:${trip.id}`,
        title: 'GPS updates missed',
        body: `${trip.tripNumber} for ${trip.driver.user.name} has not reported GPS for at least 5 minutes.`,
        severity: 'critical',
        href: '/dashboard/live-tracking',
      });
    }

    return alerts;
  }

  async listMine(user: AuthUser) {
    const [notifications, unreadCount, alerts] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.notification.count({
        where: { userId: user.id, readAt: null },
      }),
      this.getActiveAlerts(user),
    ]);
    const tripUpdateIds = notifications
      .filter(
        (notification) => notification.type === NotificationType.TRIP_UPDATE,
      )
      .map((notification) => {
        const data = notification.data;
        return data &&
          typeof data === 'object' &&
          !Array.isArray(data) &&
          typeof data.tripUpdateId === 'string'
          ? data.tripUpdateId
          : null;
      })
      .filter((id): id is string => id !== null);
    const tripUpdates = tripUpdateIds.length
      ? await this.prisma.tripUpdate.findMany({
          where: { id: { in: tripUpdateIds } },
          include: {
            trip: {
              select: {
                id: true,
                tripNumber: true,
                driver: {
                  select: { user: { select: { name: true } } },
                },
                vehicle: { select: { registrationNumber: true } },
              },
            },
            driver: { select: { user: { select: { name: true } } } },
          },
        })
      : [];
    const tripUpdateById = new Map(
      tripUpdates.map((update) => [update.id, update]),
    );

    return {
      notifications: notifications.map((notification) => {
        const data = notification.data;
        const updateId =
          data &&
          typeof data === 'object' &&
          !Array.isArray(data) &&
          typeof data.tripUpdateId === 'string'
            ? data.tripUpdateId
            : null;
        const update = updateId ? tripUpdateById.get(updateId) : undefined;
        return {
          ...notification,
          tripUpdate: update
            ? {
                id: update.id,
                type: update.type,
                description: update.description,
                latitude:
                  update.latitude === null ? null : Number(update.latitude),
                longitude:
                  update.longitude === null ? null : Number(update.longitude),
                hasPhoto: update.photoKey !== null,
                createdAt: update.createdAt,
                trip: update.trip,
                driver: update.driver.user,
                vehicle: update.trip.vehicle,
              }
            : null,
        };
      }),
      unreadCount,
      alerts,
    };
  }

  async markRead(id: string, user: AuthUser) {
    const update = await this.prisma.notification.updateMany({
      where: { id, userId: user.id, readAt: null },
      data: { readAt: new Date() },
    });
    if (update.count === 0) {
      const existing = await this.prisma.notification.findFirst({
        where: { id, userId: user.id },
      });
      if (!existing) throw new NotFoundException('Notification not found');
      return existing;
    }
    return this.prisma.notification.findFirstOrThrow({
      where: { id, userId: user.id },
    });
  }

  async markAllRead(user: AuthUser) {
    const result = await this.prisma.notification.updateMany({
      where: { userId: user.id, readAt: null },
      data: { readAt: new Date() },
    });
    return { updatedCount: result.count };
  }
}
