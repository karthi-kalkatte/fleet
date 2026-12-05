import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AdvanceRequestStatus,
  AttendanceStatus,
  CompensationBasis,
  DriverStatus,
  NotificationType,
  PayrollAdjustmentType,
  PayrollPeriodStatus,
  UserRole,
  UserStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateAdvanceRequestDto,
  ReviewAdvanceRequestDto,
} from './dto/advance-request.dto.js';
import { CreateAdvanceDto } from './dto/create-advance.dto.js';
import { CreateAttendanceDto } from './dto/create-attendance.dto.js';
import { CreateCompensationDto } from './dto/create-compensation.dto.js';
import { CreatePayrollAdjustmentDto } from './dto/create-payroll-adjustment.dto.js';
import { CreatePayrollPeriodDto } from './dto/create-payroll-period.dto.js';
import {
  RecordAdvanceRepaymentDto,
  RecordPaymentDto,
} from './dto/record-payment.dto.js';
import {
  calculateBaseAmountCents,
  fromCents,
  toCents,
} from './payroll-calculations.js';
import { assertAttendancePeriodEditable } from '../attendance/attendance-policy.js';

interface AuthUser {
  id: string;
  role: UserRole;
}

@Injectable()
export class PayrollService {
  constructor(private readonly prisma: PrismaService) {}

  private isAdmin(user: AuthUser): boolean {
    return (
      user.role === UserRole.SUPER_ADMIN ||
      user.role === UserRole.MANAGER ||
      user.role === UserRole.ACCOUNTANT
    );
  }

  private assertAdmin(user: AuthUser): void {
    if (!this.isAdmin(user)) {
      throw new ForbiddenException('You cannot access payroll administration');
    }
  }

  private handleDatabaseError(error: unknown): never {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'A record with this reference already exists',
      );
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2034'
    ) {
      throw new ConflictException('Concurrent payroll update. Please retry.');
    }
    throw error;
  }

  private monthRange(year: number, month: number) {
    return {
      from: new Date(Date.UTC(year, month - 1, 1)),
      to: new Date(Date.UTC(year, month, 1)),
    };
  }

  private dateOnly(value: string): Date {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('Invalid date');
    }
    return new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    );
  }

  async createCompensation(dto: CreateCompensationDto, user: AuthUser) {
    this.assertAdmin(user);
    if (dto.basis === CompensationBasis.DAILY && !dto.dailyWageMethod) {
      throw new BadRequestException(
        'Daily compensation requires a daily wage method',
      );
    }
    if (dto.basis !== CompensationBasis.DAILY && dto.dailyWageMethod) {
      throw new BadRequestException(
        'Daily wage method is only valid for daily compensation',
      );
    }

    const effectiveFrom = this.dateOnly(dto.effectiveFrom);
    if (effectiveFrom.getUTCDate() !== 1) {
      throw new BadRequestException(
        'Compensation revisions must take effect on the first day of a month',
      );
    }
    const driver = await this.prisma.driverProfile.findUnique({
      where: { id: dto.driverId },
      select: { id: true, status: true },
    });
    if (!driver || driver.status !== DriverStatus.ACTIVE) {
      throw new NotFoundException('Active driver not found');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const compensation = await tx.driverCompensation.create({
          data: {
            driverId: dto.driverId,
            basis: dto.basis,
            dailyWageMethod: dto.dailyWageMethod ?? null,
            amount: dto.amount,
            currency: dto.currency ?? 'INR',
            effectiveFrom,
            createdById: user.id,
          },
          include: {
            driver: { include: { user: { select: { name: true } } } },
          },
        });
        await tx.auditLog.create({
          data: {
            actorUserId: user.id,
            action: 'DRIVER_COMPENSATION_REVISION_CREATED',
            entityType: 'DriverCompensation',
            entityId: compensation.id,
            metadata: {
              driverId: dto.driverId,
              basis: dto.basis,
              effectiveFrom: effectiveFrom.toISOString(),
            },
          },
        });
        return compensation;
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async listCompensations(driverId?: string) {
    return this.prisma.driverCompensation.findMany({
      where: driverId ? { driverId } : undefined,
      orderBy: [{ driverId: 'asc' }, { effectiveFrom: 'desc' }],
      include: {
        driver: { include: { user: { select: { name: true, phone: true } } } },
        createdBy: { select: { id: true, name: true } },
      },
    });
  }

  async recordAttendance(dto: CreateAttendanceDto, user: AuthUser) {
    this.assertAdmin(user);
    const attendanceDate = this.dateOnly(dto.attendanceDate);
    const driver = await this.prisma.driverProfile.findUnique({
      where: { id: dto.driverId },
      select: { id: true, status: true },
    });
    if (!driver || driver.status !== DriverStatus.ACTIVE) {
      throw new NotFoundException('Active driver not found');
    }
    await assertAttendancePeriodEditable(this.prisma, attendanceDate);

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.driverAttendance.findUnique({
        where: {
          driverId_attendanceDate: { driverId: dto.driverId, attendanceDate },
        },
        select: { status: true, checkInAt: true, checkOutAt: true },
      });
      const checkInAt = dto.checkInAt
        ? new Date(dto.checkInAt)
        : (current?.checkInAt ?? null);
      const checkOutAt = dto.checkOutAt
        ? new Date(dto.checkOutAt)
        : (current?.checkOutAt ?? null);
      if (dto.status === AttendanceStatus.ABSENT && (checkInAt || checkOutAt)) {
        throw new BadRequestException(
          'Absent attendance cannot have recorded shift times',
        );
      }
      if (current?.checkInAt && !current.checkOutAt) {
        throw new ConflictException(
          'Shift must be checked out before attendance is finalized',
        );
      }
      if (checkInAt && checkOutAt && checkOutAt < checkInAt) {
        throw new BadRequestException(
          'Check-out time must be after check-in time',
        );
      }
      const attendance = await tx.driverAttendance.upsert({
        where: {
          driverId_attendanceDate: { driverId: dto.driverId, attendanceDate },
        },
        create: {
          driverId: dto.driverId,
          attendanceDate,
          status: dto.status,
          checkInAt,
          checkOutAt,
          note: dto.note,
          markedById: user.id,
        },
        update: {
          status: dto.status,
          checkInAt,
          checkOutAt,
          note: dto.note,
          markedById: user.id,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: current
            ? 'DRIVER_ATTENDANCE_CORRECTED'
            : 'DRIVER_ATTENDANCE_RECORDED',
          entityType: 'DriverAttendance',
          entityId: attendance.id,
          metadata: {
            driverId: dto.driverId,
            attendanceDate: attendanceDate.toISOString(),
            previousStatus: current?.status ?? null,
            status: dto.status,
            previousCheckInAt: current?.checkInAt?.toISOString() ?? null,
            checkInAt: checkInAt?.toISOString() ?? null,
            previousCheckOutAt: current?.checkOutAt?.toISOString() ?? null,
            checkOutAt: checkOutAt?.toISOString() ?? null,
          },
        },
      });
      return attendance;
    });
  }

  async listAttendance(year: number, month: number, driverId?: string) {
    const { from, to } = this.monthRange(year, month);
    return this.prisma.driverAttendance.findMany({
      where: {
        attendanceDate: { gte: from, lt: to },
        ...(driverId ? { driverId } : {}),
      },
      orderBy: [{ attendanceDate: 'asc' }, { driverId: 'asc' }],
      include: {
        driver: { include: { user: { select: { name: true, phone: true } } } },
      },
    });
  }

  async createPeriod(dto: CreatePayrollPeriodDto, user: AuthUser) {
    this.assertAdmin(user);
    try {
      return await this.prisma.payrollPeriod.create({
        data: {
          year: dto.year,
          month: dto.month,
          createdById: user.id,
        },
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async listPeriods() {
    return this.prisma.payrollPeriod.findMany({
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
      include: { _count: { select: { entries: true } } },
    });
  }

  async getPeriod(id: string) {
    const period = await this.prisma.payrollPeriod.findUnique({
      where: { id },
      include: {
        entries: {
          orderBy: { driver: { employeeCode: 'asc' } },
          include: {
            driver: {
              include: {
                user: { select: { id: true, name: true, phone: true } },
              },
            },
            compensation: true,
            adjustments: true,
            payments: { orderBy: { paidAt: 'asc' } },
          },
        },
        adjustments: {
          where: { payrollEntryId: null },
          include: {
            driver: { include: { user: { select: { name: true } } } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!period) throw new NotFoundException('Payroll period not found');
    return period;
  }

  async addAdjustment(
    periodId: string,
    dto: CreatePayrollAdjustmentDto,
    user: AuthUser,
  ) {
    this.assertAdmin(user);
    const period = await this.prisma.payrollPeriod.findUnique({
      where: { id: periodId },
      select: { status: true },
    });
    if (!period) throw new NotFoundException('Payroll period not found');
    if (period.status !== PayrollPeriodStatus.DRAFT) {
      throw new ConflictException('Only draft payroll can receive adjustments');
    }
    const driver = await this.prisma.driverProfile.findUnique({
      where: { id: dto.driverId },
      select: { id: true, status: true },
    });
    if (!driver || driver.status !== DriverStatus.ACTIVE) {
      throw new NotFoundException('Active driver not found');
    }
    return this.prisma.$transaction(async (tx) => {
      const adjustment = await tx.payrollAdjustment.create({
        data: {
          driverId: dto.driverId,
          type: dto.type,
          amount: dto.amount,
          description: dto.description,
          payrollPeriodId: periodId,
          createdById: user.id,
        },
      });
      const entry = await tx.payrollEntry.findUnique({
        where: {
          payrollPeriodId_driverId: {
            payrollPeriodId: periodId,
            driverId: dto.driverId,
          },
        },
      });
      if (entry) {
        const adjustments = await tx.payrollAdjustment.findMany({
          where: { payrollPeriodId: periodId, driverId: dto.driverId },
          select: { type: true, amount: true },
        });
        const totals = {
          INCENTIVE: 0,
          BONUS: 0,
          ALLOWANCE: 0,
          DEDUCTION: 0,
        };
        for (const item of adjustments) {
          totals[item.type] += toCents(item.amount.toString());
        }
        const base = toCents(entry.baseAmount.toString());
        const gross = base + totals.INCENTIVE + totals.BONUS + totals.ALLOWANCE;
        const net =
          gross -
          totals.DEDUCTION -
          toCents(entry.advanceRepaymentAmount.toString());
        if (net < 0) {
          throw new BadRequestException(
            'This adjustment would make the net payroll negative',
          );
        }
        await tx.payrollEntry.update({
          where: { id: entry.id },
          data: {
            incentiveAmount: fromCents(totals.INCENTIVE),
            bonusAmount: fromCents(totals.BONUS),
            allowanceAmount: fromCents(totals.ALLOWANCE),
            deductionAmount: fromCents(totals.DEDUCTION),
            grossAmount: fromCents(gross),
            netAmount: fromCents(net),
          },
        });
      }
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'PAYROLL_ADJUSTMENT_CREATED',
          entityType: 'PayrollAdjustment',
          entityId: adjustment.id,
          metadata: {
            payrollPeriodId: periodId,
            driverId: dto.driverId,
            type: dto.type,
          },
        },
      });
      return adjustment;
    });
  }

  async generatePeriod(periodId: string, user: AuthUser) {
    this.assertAdmin(user);
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const period = await tx.payrollPeriod.findUnique({
            where: { id: periodId },
            select: { id: true, year: true, month: true, status: true },
          });
          if (!period) throw new NotFoundException('Payroll period not found');
          if (period.status !== PayrollPeriodStatus.DRAFT) {
            throw new ConflictException('Only draft payroll can be generated');
          }
          const existingEntries = await tx.payrollEntry.count({
            where: { payrollPeriodId: periodId },
          });
          if (existingEntries > 0) {
            throw new ConflictException(
              'Payroll entries have already been generated',
            );
          }

          const { from, to } = this.monthRange(period.year, period.month);
          const drivers = await tx.driverProfile.findMany({
            where: {
              status: DriverStatus.ACTIVE,
              user: { status: 'ACTIVE' },
            },
            include: {
              user: { select: { name: true } },
              compensations: {
                where: { effectiveFrom: { lte: from } },
                orderBy: { effectiveFrom: 'desc' },
                take: 1,
              },
            },
          });
          const configuredDrivers = drivers.filter(
            (driver) => driver.compensations.length > 0,
          );
          if (configuredDrivers.length === 0) {
            throw new BadRequestException(
              'No active drivers have compensation effective for this month',
            );
          }

          const driverIds = configuredDrivers.map((driver) => driver.id);
          const [attendance, trips, adjustments, advances] = await Promise.all([
            tx.driverAttendance.findMany({
              where: {
                driverId: { in: driverIds },
                attendanceDate: { gte: from, lt: to },
              },
              select: { driverId: true, status: true },
            }),
            tx.trip.findMany({
              where: {
                driverId: { in: driverIds },
                status: 'COMPLETED',
                completedAt: { gte: from, lt: to },
              },
              select: { driverId: true },
            }),
            tx.payrollAdjustment.findMany({
              where: { payrollPeriodId: periodId },
              select: { driverId: true, type: true, amount: true },
            }),
            tx.driverAdvance.findMany({
              where: { driverId: { in: driverIds } },
              orderBy: [{ grantedAt: 'asc' }, { createdAt: 'asc' }],
              include: { repayments: { select: { amount: true } } },
            }),
          ]);

          const attendanceByDriver = new Map<
            string,
            { full: number; half: number }
          >();
          for (const record of attendance) {
            const counts = attendanceByDriver.get(record.driverId) ?? {
              full: 0,
              half: 0,
            };
            if (record.status === AttendanceStatus.FULL_DAY) counts.full += 1;
            if (record.status === AttendanceStatus.HALF_DAY) counts.half += 1;
            attendanceByDriver.set(record.driverId, counts);
          }
          const tripsByDriver = new Map<string, number>();
          for (const trip of trips) {
            tripsByDriver.set(
              trip.driverId,
              (tripsByDriver.get(trip.driverId) ?? 0) + 1,
            );
          }
          const adjustmentsByDriver = new Map<
            string,
            Record<PayrollAdjustmentType, number>
          >();
          for (const adjustment of adjustments) {
            const amounts = adjustmentsByDriver.get(adjustment.driverId) ?? {
              INCENTIVE: 0,
              BONUS: 0,
              ALLOWANCE: 0,
              DEDUCTION: 0,
            };
            amounts[adjustment.type] += toCents(adjustment.amount.toString());
            adjustmentsByDriver.set(adjustment.driverId, amounts);
          }
          const outstandingByDriver = new Map<string, number>();
          for (const advance of advances) {
            const principal = toCents(advance.amount.toString());
            const repaid = advance.repayments.reduce(
              (sum, repayment) => sum + toCents(repayment.amount.toString()),
              0,
            );
            outstandingByDriver.set(
              advance.driverId,
              (outstandingByDriver.get(advance.driverId) ?? 0) +
                Math.max(0, principal - repaid),
            );
          }

          for (const driver of configuredDrivers) {
            const compensation = driver.compensations[0];
            const days = attendanceByDriver.get(driver.id) ?? {
              full: 0,
              half: 0,
            };
            const completedTrips = tripsByDriver.get(driver.id) ?? 0;
            const amounts = adjustmentsByDriver.get(driver.id) ?? {
              INCENTIVE: 0,
              BONUS: 0,
              ALLOWANCE: 0,
              DEDUCTION: 0,
            };
            const base = calculateBaseAmountCents({
              basis: compensation.basis,
              dailyWageMethod: compensation.dailyWageMethod,
              amount: compensation.amount.toString(),
              fullDays: days.full,
              halfDays: days.half,
              completedTrips,
            });
            const gross =
              base +
              amounts[PayrollAdjustmentType.INCENTIVE] +
              amounts[PayrollAdjustmentType.BONUS] +
              amounts[PayrollAdjustmentType.ALLOWANCE];
            const beforeAdvance =
              gross - amounts[PayrollAdjustmentType.DEDUCTION];
            if (beforeAdvance < 0) {
              throw new BadRequestException(
                `Deductions exceed gross pay for ${driver.user.name}`,
              );
            }
            const advanceRepayment = Math.min(
              beforeAdvance,
              outstandingByDriver.get(driver.id) ?? 0,
            );
            await tx.payrollEntry.create({
              data: {
                payrollPeriodId: periodId,
                driverId: driver.id,
                compensationId: compensation.id,
                fullDays: days.full,
                halfDays: days.half,
                completedTrips,
                baseAmount: fromCents(base),
                incentiveAmount: fromCents(
                  amounts[PayrollAdjustmentType.INCENTIVE],
                ),
                bonusAmount: fromCents(amounts[PayrollAdjustmentType.BONUS]),
                allowanceAmount: fromCents(
                  amounts[PayrollAdjustmentType.ALLOWANCE],
                ),
                deductionAmount: fromCents(
                  amounts[PayrollAdjustmentType.DEDUCTION],
                ),
                advanceRepaymentAmount: fromCents(advanceRepayment),
                grossAmount: fromCents(gross),
                netAmount: fromCents(beforeAdvance - advanceRepayment),
              },
            });
          }

          await tx.auditLog.create({
            data: {
              actorUserId: user.id,
              action: 'PAYROLL_PERIOD_GENERATED',
              entityType: 'PayrollPeriod',
              entityId: periodId,
              metadata: {
                driverCount: configuredDrivers.length,
                missingCompensationCount:
                  drivers.length - configuredDrivers.length,
              },
            },
          });
          return {
            periodId,
            generatedEntries: configuredDrivers.length,
            driversMissingCompensation: drivers
              .filter((driver) => driver.compensations.length === 0)
              .map((driver) => ({
                id: driver.id,
                name: driver.user.name,
                employeeCode: driver.employeeCode,
              })),
          };
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async approvePeriod(periodId: string, user: AuthUser) {
    this.assertAdmin(user);
    return this.transitionPeriod(
      periodId,
      PayrollPeriodStatus.DRAFT,
      PayrollPeriodStatus.APPROVED,
      user,
    );
  }

  private async transitionPeriod(
    periodId: string,
    fromStatus: PayrollPeriodStatus,
    toStatus: PayrollPeriodStatus,
    user: AuthUser,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const period = await tx.payrollPeriod.findUnique({
        where: { id: periodId },
        select: { id: true, status: true },
      });
      if (!period) throw new NotFoundException('Payroll period not found');
      if (period.status !== fromStatus) {
        throw new ConflictException(
          `Payroll period must be ${fromStatus.toLowerCase()} to transition`,
        );
      }

      if (toStatus === PayrollPeriodStatus.APPROVED) {
        const entryCount = await tx.payrollEntry.count({
          where: { payrollPeriodId: periodId },
        });
        if (entryCount === 0) {
          throw new BadRequestException(
            'Generate payroll entries before approval',
          );
        }
      }

      const updated = await tx.payrollPeriod.updateMany({
        where: { id: periodId, status: fromStatus },
        data:
          toStatus === PayrollPeriodStatus.APPROVED
            ? {
                status: toStatus,
                approvedById: user.id,
                approvedAt: new Date(),
              }
            : {
                status: toStatus,
                lockedById: user.id,
                lockedAt: new Date(),
              },
      });
      if (updated.count !== 1) {
        throw new ConflictException('Payroll period has changed concurrently');
      }

      if (toStatus === PayrollPeriodStatus.LOCKED) {
        await this.recordPayrollAdvanceRepayments(tx, periodId, user.id);
      }

      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action:
            toStatus === PayrollPeriodStatus.APPROVED
              ? 'PAYROLL_PERIOD_APPROVED'
              : 'PAYROLL_PERIOD_LOCKED',
          entityType: 'PayrollPeriod',
          entityId: periodId,
        },
      });
      return tx.payrollPeriod.findUniqueOrThrow({ where: { id: periodId } });
    });
  }

  private async recordPayrollAdvanceRepayments(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    periodId: string,
    userId: string,
  ) {
    const entries = await tx.payrollEntry.findMany({
      where: { payrollPeriodId: periodId },
      include: {
        driver: {
          include: {
            advances: {
              orderBy: [{ grantedAt: 'asc' }, { createdAt: 'asc' }],
              include: { repayments: { select: { amount: true } } },
            },
          },
        },
      },
    });

    for (const entry of entries) {
      let amountToAllocate = toCents(entry.advanceRepaymentAmount.toString());
      for (const advance of entry.driver.advances) {
        if (amountToAllocate === 0) break;
        const principal = toCents(advance.amount.toString());
        const repaid = advance.repayments.reduce(
          (sum, repayment) => sum + toCents(repayment.amount.toString()),
          0,
        );
        const outstanding = Math.max(0, principal - repaid);
        const repayment = Math.min(outstanding, amountToAllocate);
        if (repayment === 0) continue;

        await tx.advanceRepayment.create({
          data: {
            advanceId: advance.id,
            payrollEntryId: entry.id,
            amount: fromCents(repayment),
            reference: `PAYROLL-ADV-${entry.id}-${advance.id}`,
            recordedById: userId,
          },
        });
        amountToAllocate -= repayment;
      }
      if (amountToAllocate > 0) {
        throw new ConflictException(
          'Advance balances changed after payroll generation; regenerate the draft',
        );
      }
    }
  }

  async lockPeriod(periodId: string, user: AuthUser) {
    this.assertAdmin(user);
    return this.transitionPeriod(
      periodId,
      PayrollPeriodStatus.APPROVED,
      PayrollPeriodStatus.LOCKED,
      user,
    );
  }

  async createPayment(
    payrollEntryId: string,
    dto: RecordPaymentDto,
    user: AuthUser,
  ) {
    this.assertAdmin(user);
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const prior = await tx.driverPayment.findUnique({
            where: { idempotencyKey: dto.idempotencyKey },
          });
          if (prior) {
            if (
              prior.payrollEntryId !== payrollEntryId ||
              toCents(prior.amount.toString()) !== toCents(dto.amount) ||
              prior.reference !== dto.reference ||
              prior.method !== dto.method
            ) {
              throw new ConflictException(
                'Idempotency key was already used for a different payment',
              );
            }
            return prior;
          }

          const entry = await tx.payrollEntry.findUnique({
            where: { id: payrollEntryId },
            include: {
              payrollPeriod: { select: { status: true } },
              compensation: { select: { currency: true } },
              driver: { select: { userId: true } },
              payments: { select: { amount: true } },
            },
          });
          if (!entry) throw new NotFoundException('Payroll entry not found');
          if (entry.payrollPeriod.status !== PayrollPeriodStatus.LOCKED) {
            throw new ConflictException('Payments require locked payroll');
          }
          const alreadyPaid = entry.payments.reduce(
            (sum, payment) => sum + toCents(payment.amount.toString()),
            0,
          );
          const amount = toCents(dto.amount);
          const netAmount = toCents(entry.netAmount.toString());
          if (alreadyPaid + amount > netAmount) {
            throw new BadRequestException(
              'Payment exceeds the remaining payroll balance',
            );
          }

          const payment = await tx.driverPayment.create({
            data: {
              payrollEntryId,
              amount: fromCents(amount),
              currency: entry.compensation.currency,
              method: dto.method,
              reference: dto.reference,
              idempotencyKey: dto.idempotencyKey,
              recordedById: user.id,
            },
          });
          await tx.auditLog.create({
            data: {
              actorUserId: user.id,
              action: 'DRIVER_PAYROLL_PAYMENT_RECORDED',
              entityType: 'DriverPayment',
              entityId: payment.id,
              metadata: { payrollEntryId, reference: dto.reference },
            },
          });
          await tx.notification.create({
            data: {
              userId: entry.driver.userId,
              type: NotificationType.SALARY_CREDITED,
              title: 'Salary credited',
              body: `${entry.compensation.currency} ${fromCents(amount)} has been credited to your account.`,
              data: { payrollEntryId, paymentId: payment.id },
            },
          });
          return payment;
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async createAdvance(dto: CreateAdvanceDto, user: AuthUser) {
    this.assertAdmin(user);
    const driver = await this.prisma.driverProfile.findUnique({
      where: { id: dto.driverId },
      select: { id: true, status: true },
    });
    if (!driver || driver.status !== DriverStatus.ACTIVE) {
      throw new NotFoundException('Active driver not found');
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const advance = await tx.driverAdvance.create({
          data: {
            driverId: dto.driverId,
            amount: dto.amount,
            currency: dto.currency ?? 'INR',
            reference: dto.reference.trim(),
            reason: dto.reason.trim(),
            createdById: user.id,
          },
        });
        await tx.auditLog.create({
          data: {
            actorUserId: user.id,
            action: 'DRIVER_ADVANCE_CREATED',
            entityType: 'DriverAdvance',
            entityId: advance.id,
            metadata: { driverId: dto.driverId, reference: dto.reference },
          },
        });
        if (dto.advanceRequestId) {
          const request = await tx.advanceRequest.findUnique({
            where: { id: dto.advanceRequestId },
            include: { driver: { select: { userId: true } } },
          });
          if (!request || request.driverId !== dto.driverId) {
            throw new BadRequestException(
              'Advance request does not belong to this driver',
            );
          }
          if (request.status !== AdvanceRequestStatus.PENDING) {
            throw new ConflictException(
              'This advance request has already been reviewed',
            );
          }
          await tx.advanceRequest.update({
            where: { id: request.id },
            data: {
              status: AdvanceRequestStatus.APPROVED,
              reviewedById: user.id,
              reviewedAt: new Date(),
              driverAdvanceId: advance.id,
            },
          });
          await tx.notification.create({
            data: {
              userId: request.driver.userId,
              type: NotificationType.ADVANCE_REQUEST_APPROVED,
              title: 'Advance approved',
              body: `Your advance of ${advance.amount.toString()} was recorded and will be deducted from your next salary.`,
              data: { advanceRequestId: request.id, driverAdvanceId: advance.id },
            },
          });
        }
        return advance;
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async requestAdvance(dto: CreateAdvanceRequestDto, user: AuthUser) {
    if (user.role !== UserRole.DRIVER) {
      throw new ForbiddenException('Only drivers can request an advance');
    }
    const driver = await this.prisma.driverProfile.findUnique({
      where: { userId: user.id },
      select: { id: true, status: true, user: { select: { name: true } } },
    });
    if (!driver || driver.status !== DriverStatus.ACTIVE) {
      throw new ForbiddenException('An active driver profile is required');
    }

    return this.prisma.$transaction(async (tx) => {
      const request = await tx.advanceRequest.create({
        data: {
          driverId: driver.id,
          amount: dto.amount,
          reason: dto.reason.trim(),
        },
      });
      const admins = await tx.user.findMany({
        where: {
          status: UserStatus.ACTIVE,
          role: { in: [UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.ACCOUNTANT] },
        },
        select: { id: true },
      });
      await tx.notification.createMany({
        data: admins.map((admin) => ({
          userId: admin.id,
          type: NotificationType.ADVANCE_REQUESTED,
          title: 'Advance requested',
          body: `${driver.user.name} requested an advance of ${dto.amount}.`,
          data: { advanceRequestId: request.id, driverId: driver.id },
        })),
      });
      return request;
    });
  }

  async listMyAdvanceRequests(user: AuthUser) {
    return this.prisma.advanceRequest.findMany({
      where: { driver: { userId: user.id } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listAdvanceRequests(user: AuthUser) {
    this.assertAdmin(user);
    return this.prisma.advanceRequest.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        driver: {
          select: {
            id: true,
            employeeCode: true,
            user: { select: { name: true, phone: true } },
          },
        },
      },
    });
  }

  async reviewAdvanceRequest(
    requestId: string,
    action: 'approve' | 'reject',
    dto: ReviewAdvanceRequestDto,
    user: AuthUser,
  ) {
    this.assertAdmin(user);
    const reviewNote = dto.reviewNote?.trim() || null;
    if (action === 'reject' && !reviewNote) {
      throw new BadRequestException(
        'A reason is required to reject an advance request',
      );
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const request = await tx.advanceRequest.findUnique({
            where: { id: requestId },
            include: { driver: { select: { userId: true } } },
          });
          if (!request) throw new NotFoundException('Advance request not found');
          if (request.status !== AdvanceRequestStatus.PENDING) {
            throw new ConflictException(
              'This advance request has already been reviewed',
            );
          }

          const reviewedAt = new Date();
          let updated;
          if (action === 'approve') {
            const advance = await tx.driverAdvance.create({
              data: {
                driverId: request.driverId,
                amount: request.amount,
                currency: request.currency,
                reference: `ADVREQ-${request.id}`,
                reason: request.reason,
                createdById: user.id,
              },
            });
            updated = await tx.advanceRequest.update({
              where: { id: requestId },
              data: {
                status: AdvanceRequestStatus.APPROVED,
                reviewedById: user.id,
                reviewedAt,
                reviewNote,
                driverAdvanceId: advance.id,
              },
            });
          } else {
            updated = await tx.advanceRequest.update({
              where: { id: requestId },
              data: {
                status: AdvanceRequestStatus.REJECTED,
                reviewedById: user.id,
                reviewedAt,
                reviewNote,
              },
            });
          }

          const approved = action === 'approve';
          await tx.notification.create({
            data: {
              userId: request.driver.userId,
              type: approved
                ? NotificationType.ADVANCE_REQUEST_APPROVED
                : NotificationType.ADVANCE_REQUEST_REJECTED,
              title: approved ? 'Advance approved' : 'Advance rejected',
              body: approved
                ? `Your advance of ${request.amount.toString()} was approved and will be deducted from your next salary.`
                : `Your advance request was rejected. Reason: ${reviewNote}`,
              data: { advanceRequestId: requestId },
            },
          });
          await tx.auditLog.create({
            data: {
              actorUserId: user.id,
              action: approved
                ? 'ADVANCE_REQUEST_APPROVED'
                : 'ADVANCE_REQUEST_REJECTED',
              entityType: 'AdvanceRequest',
              entityId: requestId,
              metadata: { reviewNote },
            },
          });
          return updated;
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async listAdvances(user: AuthUser) {
    const where = this.isAdmin(user) ? {} : { driver: { userId: user.id } };
    return this.prisma.driverAdvance.findMany({
      where,
      orderBy: { grantedAt: 'desc' },
      include: {
        driver: { include: { user: { select: { id: true, name: true } } } },
        repayments: { orderBy: { createdAt: 'asc' } },
      },
    });
  }

  async recordAdvanceRepayment(
    advanceId: string,
    dto: RecordAdvanceRepaymentDto,
    user: AuthUser,
  ) {
    this.assertAdmin(user);
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const advance = await tx.driverAdvance.findUnique({
            where: { id: advanceId },
            include: {
              repayments: { select: { amount: true } },
            },
          });
          if (!advance) throw new NotFoundException('Driver advance not found');
          const principal = toCents(advance.amount.toString());
          const repaid = advance.repayments.reduce(
            (sum, repayment) => sum + toCents(repayment.amount.toString()),
            0,
          );
          const amount = toCents(dto.amount);
          if (amount > principal - repaid) {
            throw new BadRequestException(
              'Repayment exceeds the outstanding advance balance',
            );
          }

          const pendingEntry = await tx.payrollEntry.findFirst({
            where: {
              driverId: advance.driverId,
              payrollPeriod: {
                status: {
                  in: [PayrollPeriodStatus.DRAFT, PayrollPeriodStatus.APPROVED],
                },
              },
            },
            select: { id: true },
          });
          if (pendingEntry) {
            throw new ConflictException(
              'Record repayments after resolving the pending payroll period',
            );
          }

          const repayment = await tx.advanceRepayment.create({
            data: {
              advanceId,
              amount: fromCents(amount),
              reference: dto.reference.trim(),
              recordedById: user.id,
            },
          });
          await tx.auditLog.create({
            data: {
              actorUserId: user.id,
              action: 'DRIVER_ADVANCE_REPAYMENT_RECORDED',
              entityType: 'AdvanceRepayment',
              entityId: repayment.id,
              metadata: { advanceId, reference: dto.reference },
            },
          });
          return repayment;
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async getMyStatements(user: AuthUser) {
    if (user.role !== UserRole.DRIVER) {
      throw new ForbiddenException(
        'Only drivers can view their own statements',
      );
    }
    return this.prisma.payrollEntry.findMany({
      where: { driver: { userId: user.id } },
      orderBy: [
        { payrollPeriod: { year: 'desc' } },
        { payrollPeriod: { month: 'desc' } },
      ],
      include: {
        payrollPeriod: { select: { year: true, month: true, status: true } },
        payments: { orderBy: { paidAt: 'asc' } },
        compensation: {
          select: { basis: true, currency: true, effectiveFrom: true },
        },
      },
    });
  }
}
