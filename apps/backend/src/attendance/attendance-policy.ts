import { ConflictException } from '@nestjs/common';
import { PayrollPeriodStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export async function assertAttendancePeriodEditable(
  prisma: PrismaService,
  attendanceDate: Date,
) {
  const year = attendanceDate.getUTCFullYear();
  const month = attendanceDate.getUTCMonth() + 1;
  const period = await prisma.payrollPeriod.findUnique({
    where: { year_month: { year, month } },
    select: { status: true, entries: { select: { id: true }, take: 1 } },
  });
  if (
    period?.status !== undefined &&
    (period.status !== PayrollPeriodStatus.DRAFT || period.entries.length > 0)
  ) {
    throw new ConflictException(
      'Attendance for a generated or finalized payroll period cannot be changed',
    );
  }
}
