ALTER TYPE "AttendanceStatus" ADD VALUE 'PENDING';

CREATE TYPE "LeaveRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "DriverAttendance"
ADD COLUMN "checkInAt" TIMESTAMP(3),
ADD COLUMN "checkOutAt" TIMESTAMP(3);

CREATE TABLE "LeaveRequest" (
    "id" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "LeaveRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reviewReason" TEXT,
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaveRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LeaveRequest_driverId_startDate_status_idx"
ON "LeaveRequest"("driverId", "startDate", "status");

CREATE INDEX "LeaveRequest_status_createdAt_idx"
ON "LeaveRequest"("status", "createdAt");

ALTER TABLE "LeaveRequest"
ADD CONSTRAINT "LeaveRequest_driverId_fkey"
FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LeaveRequest"
ADD CONSTRAINT "LeaveRequest_reviewedById_fkey"
FOREIGN KEY ("reviewedById") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
