CREATE TYPE "MaintenanceType" AS ENUM (
    'SCHEDULED_SERVICE',
    'REPAIR',
    'TYRE',
    'BATTERY',
    'INSPECTION',
    'OTHER'
);

CREATE TYPE "MaintenanceStatus" AS ENUM (
    'SCHEDULED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED'
);

CREATE TABLE "MaintenanceRecord" (
    "id" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "type" "MaintenanceType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "vendor" TEXT,
    "status" "MaintenanceStatus" NOT NULL DEFAULT 'SCHEDULED',
    "scheduledAt" DATE,
    "dueOdometer" DECIMAL(12,2),
    "completedAt" TIMESTAMP(3),
    "odometer" DECIMAL(12,2),
    "cost" DECIMAL(12,2),
    "nextDueAt" DATE,
    "nextDueOdometer" DECIMAL(12,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MaintenanceRecord_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MaintenanceRecord_vehicleId_status_scheduledAt_idx"
ON "MaintenanceRecord"("vehicleId", "status", "scheduledAt");

CREATE INDEX "MaintenanceRecord_status_scheduledAt_idx"
ON "MaintenanceRecord"("status", "scheduledAt");

CREATE INDEX "MaintenanceRecord_dueOdometer_idx"
ON "MaintenanceRecord"("dueOdometer");

ALTER TABLE "MaintenanceRecord"
ADD CONSTRAINT "MaintenanceRecord_vehicleId_fkey"
FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceRecord"
ADD CONSTRAINT "MaintenanceRecord_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
