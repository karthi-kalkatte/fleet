CREATE TYPE "CompensationBasis" AS ENUM ('DAILY', 'MONTHLY', 'YEARLY');
CREATE TYPE "DailyWageMethod" AS ENUM (
    'ATTENDANCE',
    'PER_COMPLETED_TRIP',
    'PER_WORKING_DAY'
);
CREATE TYPE "AttendanceStatus" AS ENUM ('FULL_DAY', 'HALF_DAY', 'ABSENT');
CREATE TYPE "PayrollPeriodStatus" AS ENUM ('DRAFT', 'APPROVED', 'LOCKED');
CREATE TYPE "PayrollAdjustmentType" AS ENUM (
    'INCENTIVE',
    'BONUS',
    'ALLOWANCE',
    'DEDUCTION'
);
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'BANK_TRANSFER', 'UPI', 'OTHER');

CREATE TABLE "DriverCompensation" (
    "id" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "basis" "CompensationBasis" NOT NULL,
    "dailyWageMethod" "DailyWageMethod",
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "effectiveFrom" DATE NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DriverCompensation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DriverAttendance" (
    "id" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "attendanceDate" DATE NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    "note" TEXT,
    "markedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DriverAttendance_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayrollPeriod" (
    "id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "status" "PayrollPeriodStatus" NOT NULL DEFAULT 'DRAFT',
    "createdById" UUID NOT NULL,
    "approvedById" UUID,
    "approvedAt" TIMESTAMP(3),
    "lockedById" UUID,
    "lockedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PayrollPeriod_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayrollEntry" (
    "id" UUID NOT NULL,
    "payrollPeriodId" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "compensationId" UUID NOT NULL,
    "fullDays" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "halfDays" INTEGER NOT NULL DEFAULT 0,
    "completedTrips" INTEGER NOT NULL DEFAULT 0,
    "baseAmount" DECIMAL(12,2) NOT NULL,
    "incentiveAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "bonusAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "allowanceAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "deductionAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "advanceRepaymentAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "grossAmount" DECIMAL(12,2) NOT NULL,
    "netAmount" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PayrollEntry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayrollAdjustment" (
    "id" UUID NOT NULL,
    "payrollPeriodId" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "payrollEntryId" UUID,
    "type" "PayrollAdjustmentType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "description" TEXT NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayrollAdjustment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DriverAdvance" (
    "id" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "reference" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DriverAdvance_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AdvanceRepayment" (
    "id" UUID NOT NULL,
    "advanceId" UUID NOT NULL,
    "payrollEntryId" UUID,
    "amount" DECIMAL(12,2) NOT NULL,
    "reference" TEXT NOT NULL,
    "recordedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdvanceRepayment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DriverPayment" (
    "id" UUID NOT NULL,
    "payrollEntryId" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "method" "PaymentMethod" NOT NULL,
    "reference" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DriverPayment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DriverCompensation_driverId_effectiveFrom_key"
    ON "DriverCompensation"("driverId", "effectiveFrom");
CREATE UNIQUE INDEX "DriverAttendance_driverId_attendanceDate_key"
    ON "DriverAttendance"("driverId", "attendanceDate");
CREATE INDEX "DriverAttendance_attendanceDate_status_idx"
    ON "DriverAttendance"("attendanceDate", "status");
CREATE UNIQUE INDEX "PayrollPeriod_year_month_key"
    ON "PayrollPeriod"("year", "month");
CREATE INDEX "PayrollPeriod_status_year_month_idx"
    ON "PayrollPeriod"("status", "year", "month");
CREATE UNIQUE INDEX "PayrollEntry_payrollPeriodId_driverId_key"
    ON "PayrollEntry"("payrollPeriodId", "driverId");
CREATE INDEX "PayrollEntry_driverId_payrollPeriodId_idx"
    ON "PayrollEntry"("driverId", "payrollPeriodId");
CREATE INDEX "PayrollAdjustment_payrollPeriodId_driverId_type_idx"
    ON "PayrollAdjustment"("payrollPeriodId", "driverId", "type");
CREATE UNIQUE INDEX "DriverAdvance_reference_key"
    ON "DriverAdvance"("reference");
CREATE INDEX "DriverAdvance_driverId_grantedAt_idx"
    ON "DriverAdvance"("driverId", "grantedAt");
CREATE UNIQUE INDEX "AdvanceRepayment_reference_key"
    ON "AdvanceRepayment"("reference");
CREATE INDEX "AdvanceRepayment_advanceId_createdAt_idx"
    ON "AdvanceRepayment"("advanceId", "createdAt");
CREATE UNIQUE INDEX "DriverPayment_reference_key"
    ON "DriverPayment"("reference");
CREATE UNIQUE INDEX "DriverPayment_idempotencyKey_key"
    ON "DriverPayment"("idempotencyKey");
CREATE INDEX "DriverPayment_payrollEntryId_paidAt_idx"
    ON "DriverPayment"("payrollEntryId", "paidAt");

ALTER TABLE "DriverCompensation" ADD CONSTRAINT "DriverCompensation_driverId_fkey"
    FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DriverCompensation" ADD CONSTRAINT "DriverCompensation_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DriverAttendance" ADD CONSTRAINT "DriverAttendance_driverId_fkey"
    FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DriverAttendance" ADD CONSTRAINT "DriverAttendance_markedById_fkey"
    FOREIGN KEY ("markedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollPeriod" ADD CONSTRAINT "PayrollPeriod_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollPeriod" ADD CONSTRAINT "PayrollPeriod_approvedById_fkey"
    FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PayrollPeriod" ADD CONSTRAINT "PayrollPeriod_lockedById_fkey"
    FOREIGN KEY ("lockedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PayrollEntry" ADD CONSTRAINT "PayrollEntry_payrollPeriodId_fkey"
    FOREIGN KEY ("payrollPeriodId") REFERENCES "PayrollPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollEntry" ADD CONSTRAINT "PayrollEntry_driverId_fkey"
    FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollEntry" ADD CONSTRAINT "PayrollEntry_compensationId_fkey"
    FOREIGN KEY ("compensationId") REFERENCES "DriverCompensation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollAdjustment" ADD CONSTRAINT "PayrollAdjustment_payrollPeriodId_fkey"
    FOREIGN KEY ("payrollPeriodId") REFERENCES "PayrollPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollAdjustment" ADD CONSTRAINT "PayrollAdjustment_driverId_fkey"
    FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollAdjustment" ADD CONSTRAINT "PayrollAdjustment_payrollEntryId_fkey"
    FOREIGN KEY ("payrollEntryId") REFERENCES "PayrollEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollAdjustment" ADD CONSTRAINT "PayrollAdjustment_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DriverAdvance" ADD CONSTRAINT "DriverAdvance_driverId_fkey"
    FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DriverAdvance" ADD CONSTRAINT "DriverAdvance_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AdvanceRepayment" ADD CONSTRAINT "AdvanceRepayment_advanceId_fkey"
    FOREIGN KEY ("advanceId") REFERENCES "DriverAdvance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AdvanceRepayment" ADD CONSTRAINT "AdvanceRepayment_payrollEntryId_fkey"
    FOREIGN KEY ("payrollEntryId") REFERENCES "PayrollEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AdvanceRepayment" ADD CONSTRAINT "AdvanceRepayment_recordedById_fkey"
    FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DriverPayment" ADD CONSTRAINT "DriverPayment_payrollEntryId_fkey"
    FOREIGN KEY ("payrollEntryId") REFERENCES "PayrollEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DriverPayment" ADD CONSTRAINT "DriverPayment_recordedById_fkey"
    FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
