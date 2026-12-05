-- CreateEnum
CREATE TYPE "AdvanceRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'ADVANCE_REQUESTED';
ALTER TYPE "NotificationType" ADD VALUE 'ADVANCE_REQUEST_APPROVED';
ALTER TYPE "NotificationType" ADD VALUE 'ADVANCE_REQUEST_REJECTED';
ALTER TYPE "NotificationType" ADD VALUE 'SALARY_CREDITED';

-- CreateTable
CREATE TABLE "AdvanceRequest" (
    "id" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "reason" TEXT NOT NULL,
    "status" "AdvanceRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reviewNote" TEXT,
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "driverAdvanceId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdvanceRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdvanceRequest_driverAdvanceId_key" ON "AdvanceRequest"("driverAdvanceId");

-- CreateIndex
CREATE INDEX "AdvanceRequest_driverId_createdAt_idx" ON "AdvanceRequest"("driverId", "createdAt");

-- CreateIndex
CREATE INDEX "AdvanceRequest_status_createdAt_idx" ON "AdvanceRequest"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "AdvanceRequest" ADD CONSTRAINT "AdvanceRequest_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdvanceRequest" ADD CONSTRAINT "AdvanceRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdvanceRequest" ADD CONSTRAINT "AdvanceRequest_driverAdvanceId_fkey" FOREIGN KEY ("driverAdvanceId") REFERENCES "DriverAdvance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
