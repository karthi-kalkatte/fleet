CREATE TYPE "FuelEntryStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "FuelEntry" (
    "id" UUID NOT NULL,
    "tripId" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "submittedById" UUID NOT NULL,
    "approvedById" UUID,
    "volumeLiters" DECIMAL(10,3) NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "totalCost" DECIMAL(12,2) NOT NULL,
    "fuelStation" TEXT,
    "odometer" DECIMAL(12,2) NOT NULL,
    "receiptKey" TEXT,
    "isFullTank" BOOLEAN NOT NULL DEFAULT false,
    "status" "FuelEntryStatus" NOT NULL DEFAULT 'PENDING',
    "approvedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FuelEntry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FuelEntry_tripId_createdAt_idx"
    ON "FuelEntry"("tripId", "createdAt");
CREATE INDEX "FuelEntry_vehicleId_status_odometer_idx"
    ON "FuelEntry"("vehicleId", "status", "odometer");
CREATE INDEX "FuelEntry_status_createdAt_idx"
    ON "FuelEntry"("status", "createdAt");

ALTER TABLE "FuelEntry" ADD CONSTRAINT "FuelEntry_tripId_fkey"
    FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FuelEntry" ADD CONSTRAINT "FuelEntry_driverId_fkey"
    FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FuelEntry" ADD CONSTRAINT "FuelEntry_vehicleId_fkey"
    FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FuelEntry" ADD CONSTRAINT "FuelEntry_submittedById_fkey"
    FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FuelEntry" ADD CONSTRAINT "FuelEntry_approvedById_fkey"
    FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
