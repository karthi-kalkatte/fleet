import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  DriverStatus,
  LeaveRequestStatus,
  NotificationType,
  UserRole,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { assertAttendancePeriodEditable } from './attendance-policy.js';
import { CheckInDto } from './dto/check-in.dto.js';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  private dateOnly(value: string): Date {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException('Date must use YYYY-MM-DD format');
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException('Invalid date');
    }
    return date;
  }

  private async getActiveDriver(user: AuthUser) {
    if (user.role !== UserRole.DRIVER) {
      throw new ForbiddenException('Only drivers can manage their attendance');
    }
    const driver = await this.prisma.driverProfile.findUnique({
      where: { userId: user.id },
      select: { id: true, status: true, user: { select: { name: true } } },
    });
    if (!driver || driver.status !== DriverStatus.ACTIVE) {
      throw new ForbiddenException('An active driver profile is required');
    }
    return driver;
  }

  private assertManager(user: AuthUser) {
    if (user.role !== UserRole.SUPER_ADMIN && user.role !== UserRole.MANAGER) {
      throw new ForbiddenException(
        'Only managers can review driver leave requests',
      );
    }
  }

  private localAttendanceDate(now: Date, timezoneOffsetMinutes = 0) {
    if (
      !Number.isInteger(timezoneOffsetMinutes) ||
      timezoneOffsetMinutes < -840 ||
      timezoneOffsetMinutes > 840
    ) {
      throw new BadRequestException('Invalid timezone offset');
    }
    const localDate = new Date(now.getTime() + timezoneOffsetMinutes * 60_000);
    return this.dateOnly(localDate.toISOString().slice(0, 10));
  }

  async getMine(user: AuthUser, timezoneOffsetMinutes = 0) {
    const driver = await this.getActiveDriver(user);
    const today = this.localAttendanceDate(new Date(), timezoneOffsetMinutes);
    const monthStart = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1),
    );
    const monthEnd = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1),
    );
    const [current, history] = await Promise.all([
      this.prisma.driverAttendance.findUnique({
        where: {
          driverId_attendanceDate: {
            driverId: driver.id,
            attendanceDate: today,
          },
        },
      }),
      this.prisma.driverAttendance.findMany({
        where: {
          driverId: driver.id,
          attendanceDate: { gte: monthStart, lt: monthEnd },
        },
        orderBy: { attendanceDate: 'desc' },
      }),
    ]);
    return { today: current, history };
  }

  async checkIn(dto: CheckInDto, user: AuthUser) {
    const driver = await this.getActiveDriver(user);
    const now = new Date();
    const attendanceDate = this.localAttendanceDate(
      now,
      dto.timezoneOffsetMinutes,
    );
    await assertAttendancePeriodEditable(this.prisma, attendanceDate);
    const approvedLeave = await this.prisma.leaveRequest.findFirst({
      where: {
        driverId: driver.id,
        status: LeaveRequestStatus.APPROVED,
        startDate: { lte: attendanceDate },
        endDate: { gte: attendanceDate },
      },
      select: { id: true },
    });
    if (approvedLeave) {
      throw new ConflictException(
        'You have approved leave for this date and cannot check in',
      );
    }
    const openAttendance = await this.prisma.driverAttendance.findFirst({
      where: {
        driverId: driver.id,
        checkInAt: { not: null },
        checkOutAt: null,
      },
      orderBy: { attendanceDate: 'desc' },
      select: { attendanceDate: true },
    });
    if (openAttendance) {
      throw new ConflictException(
        'Check out of your previous shift before starting another',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.driverAttendance.findUnique({
        where: {
          driverId_attendanceDate: {
            driverId: driver.id,
            attendanceDate,
          },
        },
      });
      if (current?.checkInAt || current?.checkOutAt) {
        throw new ConflictException('Attendance has already been checked in');
      }
      if (current && current.status !== AttendanceStatus.PENDING) {
        throw new ConflictException(
          'Attendance was already finalized by a manager',
        );
      }

      const attendance = current
        ? await tx.driverAttendance.update({
            where: { id: current.id },
            data: { checkInAt: now, markedById: user.id },
          })
        : await tx.driverAttendance.create({
            data: {
              driverId: driver.id,
              attendanceDate,
              status: AttendanceStatus.PENDING,
              checkInAt: now,
              markedById: user.id,
            },
          });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'DRIVER_ATTENDANCE_CHECKED_IN',
          entityType: 'DriverAttendance',
          entityId: attendance.id,
          metadata: {
            driverId: driver.id,
            attendanceDate: attendanceDate.toISOString(),
            checkInAt: now.toISOString(),
          },
        },
      });
      return attendance;
    });
  }

  async checkOut(user: AuthUser) {
    const driver = await this.getActiveDriver(user);
    const now = new Date();
    const current = await this.prisma.driverAttendance.findFirst({
      where: {
        driverId: driver.id,
        checkInAt: { not: null },
        checkOutAt: null,
      },
      orderBy: { attendanceDate: 'desc' },
    });
    if (!current?.checkInAt) {
      throw new ConflictException('Check in before checking out');
    }
    const attendanceDate = current.attendanceDate;
    await assertAttendancePeriodEditable(this.prisma, attendanceDate);
    if (current.status !== AttendanceStatus.PENDING) {
      throw new ConflictException(
        'Attendance was already finalized by a manager',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const result = await tx.driverAttendance.updateMany({
        where: {
          id: current.id,
          checkOutAt: null,
          status: AttendanceStatus.PENDING,
        },
        data: { checkOutAt: now },
      });
      if (result.count !== 1) {
        throw new ConflictException(
          'Attendance was checked out or finalized by another request',
        );
      }
      const updated = await tx.driverAttendance.findUniqueOrThrow({
        where: { id: current.id },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'DRIVER_ATTENDANCE_CHECKED_OUT',
          entityType: 'DriverAttendance',
          entityId: updated.id,
          metadata: {
            driverId: driver.id,
            attendanceDate: attendanceDate.toISOString(),
            checkInAt: current.checkInAt?.toISOString(),
            checkOutAt: now.toISOString(),
          },
        },
      });
      return updated;
    });
  }

  async createLeaveRequest(dto: CreateLeaveRequestDto, user: AuthUser) {
    const driver = await this.getActiveDriver(user);
    const startDate = this.dateOnly(dto.startDate);
    const endDate = this.dateOnly(dto.endDate);
    const today = this.localAttendanceDate(
      new Date(),
      dto.timezoneOffsetMinutes,
    );
    if (startDate < today) {
      throw new BadRequestException('Leave cannot start in the past');
    }
    if (endDate < startDate) {
      throw new BadRequestException(
        'Leave end date must be on or after the start date',
      );
    }
    const dayAfterEnd = new Date(endDate);
    dayAfterEnd.setUTCDate(dayAfterEnd.getUTCDate() + 1);
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const workedDay = await tx.driverAttendance.findFirst({
            where: {
              driverId: driver.id,
              attendanceDate: { gte: startDate, lt: dayAfterEnd },
              OR: [
                { checkInAt: { not: null } },
                {
                  status: {
                    in: [AttendanceStatus.FULL_DAY, AttendanceStatus.HALF_DAY],
                  },
                },
              ],
            },
            select: { id: true },
          });
          if (workedDay) {
            throw new ConflictException(
              'Leave cannot overlap attendance already recorded for work',
            );
          }

          const overlap = await tx.leaveRequest.findFirst({
            where: {
              driverId: driver.id,
              status: {
                in: [LeaveRequestStatus.PENDING, LeaveRequestStatus.APPROVED],
              },
              startDate: { lte: endDate },
              endDate: { gte: startDate },
            },
            select: { id: true },
          });
          if (overlap) {
            throw new ConflictException(
              'A pending or approved leave request already covers these dates',
            );
          }

          const request = await tx.leaveRequest.create({
            data: {
              driverId: driver.id,
              startDate,
              endDate,
              reason: dto.reason.trim(),
            },
          });
          const reviewers = await tx.user.findMany({
            where: {
              role: { in: [UserRole.SUPER_ADMIN, UserRole.MANAGER] },
              status: 'ACTIVE',
            },
            select: { id: true },
          });
          if (reviewers.length > 0) {
            await tx.notification.createMany({
              data: reviewers.map((reviewer) => ({
                userId: reviewer.id,
                title: 'Driver leave request',
                body: `${driver.user.name} requested leave from ${startDate.toISOString().slice(0, 10)} to ${endDate.toISOString().slice(0, 10)}.`,
                type: NotificationType.LEAVE_REQUESTED,
                data: { leaveRequestId: request.id },
              })),
            });
          }
          await tx.auditLog.create({
            data: {
              actorUserId: user.id,
              action: 'DRIVER_LEAVE_REQUESTED',
              entityType: 'LeaveRequest',
              entityId: request.id,
              metadata: {
                driverId: driver.id,
                startDate: startDate.toISOString(),
                endDate: endDate.toISOString(),
              },
            },
          });
          return request;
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
        throw new ConflictException(
          'A concurrent attendance or leave update occurred. Please retry.',
        );
      }
      throw error;
    }
  }

  async listMyLeaveRequests(user: AuthUser) {
    const driver = await this.getActiveDriver(user);
    return this.prisma.leaveRequest.findMany({
      where: { driverId: driver.id },
      orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        reviewedBy: { select: { id: true, name: true } },
      },
    });
  }

  async listLeaveRequests(user: AuthUser) {
    this.assertManager(user);
    return this.prisma.leaveRequest.findMany({
      orderBy: [{ status: 'asc' }, { startDate: 'asc' }],
      include: {
        driver: {
          select: {
            id: true,
            employeeCode: true,
            user: { select: { name: true, phone: true } },
          },
        },
        reviewedBy: { select: { id: true, name: true } },
      },
    });
  }

  async reviewLeaveRequest(
    requestId: string,
    approved: boolean,
    reason: string | undefined,
    user: AuthUser,
  ) {
    this.assertManager(user);
    const reviewReason = reason?.trim();
    if (!approved && !reviewReason) {
      throw new BadRequestException('A rejection reason is required');
    }

    return this.prisma.$transaction(async (tx) => {
      const request = await tx.leaveRequest.findUnique({
        where: { id: requestId },
        include: {
          driver: { select: { userId: true } },
        },
      });
      if (!request) throw new NotFoundException('Leave request not found');
      if (request.status !== LeaveRequestStatus.PENDING) {
        throw new ConflictException('Leave request has already been reviewed');
      }

      if (approved) {
        const dayAfterEnd = new Date(request.endDate);
        dayAfterEnd.setUTCDate(dayAfterEnd.getUTCDate() + 1);
        const workedDay = await tx.driverAttendance.findFirst({
          where: {
            driverId: request.driverId,
            attendanceDate: { gte: request.startDate, lt: dayAfterEnd },
            OR: [
              { checkInAt: { not: null } },
              {
                status: {
                  in: [AttendanceStatus.FULL_DAY, AttendanceStatus.HALF_DAY],
                },
              },
            ],
          },
          select: { id: true },
        });
        if (workedDay) {
          throw new ConflictException(
            'Leave cannot be approved because attendance has already been recorded for work',
          );
        }
        const overlap = await tx.leaveRequest.findFirst({
          where: {
            id: { not: requestId },
            driverId: request.driverId,
            status: LeaveRequestStatus.APPROVED,
            startDate: { lte: request.endDate },
            endDate: { gte: request.startDate },
          },
          select: { id: true },
        });
        if (overlap) {
          throw new ConflictException(
            'Another approved leave request overlaps these dates',
          );
        }
      }

      const update = await tx.leaveRequest.updateMany({
        where: { id: requestId, status: LeaveRequestStatus.PENDING },
        data: {
          status: approved
            ? LeaveRequestStatus.APPROVED
            : LeaveRequestStatus.REJECTED,
          reviewReason: reviewReason ?? null,
          reviewedById: user.id,
          reviewedAt: new Date(),
        },
      });
      if (update.count !== 1) {
        throw new ConflictException('Leave request has already been reviewed');
      }
      const updated = await tx.leaveRequest.findUniqueOrThrow({
        where: { id: requestId },
      });
      await tx.notification.create({
        data: {
          userId: request.driver.userId,
          title: approved ? 'Leave request approved' : 'Leave request rejected',
          body: approved
            ? `Your leave from ${request.startDate.toISOString().slice(0, 10)} to ${request.endDate.toISOString().slice(0, 10)} was approved.`
            : `Your leave request was rejected: ${reviewReason}`,
          type: approved
            ? NotificationType.LEAVE_APPROVED
            : NotificationType.LEAVE_REJECTED,
          data: { leaveRequestId: requestId },
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: approved ? 'DRIVER_LEAVE_APPROVED' : 'DRIVER_LEAVE_REJECTED',
          entityType: 'LeaveRequest',
          entityId: requestId,
          metadata: {
            driverId: request.driverId,
            startDate: request.startDate.toISOString(),
            endDate: request.endDate.toISOString(),
            reason: reviewReason ?? null,
          },
        },
      });
      return updated;
    });
  }
}
