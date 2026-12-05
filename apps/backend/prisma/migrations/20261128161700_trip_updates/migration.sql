ALTER TYPE "NotificationType" ADD VALUE 'TRIP_UPDATE';

CREATE TYPE "TripUpdateType" AS ENUM (
  'WAITING_FOR_FUEL',
  'WAITING_FOR_LOAD',
  'WAITING_FOR_UNLOAD',
  'TRIP_DELAYED',
  'ADDITIONAL_DETAILS',
  'BREAKDOWN',
  'ACCIDENT',
  'ROUTE_DIVERSION',
  'DELIVERY_ISSUE'
);

CREATE TABLE "TripUpdate" (
  "id" UUID NOT NULL,
  "tripId" UUID NOT NULL,
  "driverId" UUID NOT NULL,
  "type" "TripUpdateType" NOT NULL,
  "description" TEXT NOT NULL,
  "latitude" DECIMAL(10,7),
  "longitude" DECIMAL(10,7),
  "photoKey" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "TripUpdate_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TripUpdate_tripId_createdAt_idx" ON "TripUpdate"("tripId", "createdAt");
CREATE INDEX "TripUpdate_driverId_createdAt_idx" ON "TripUpdate"("driverId", "createdAt");

ALTER TABLE "TripUpdate"
  ADD CONSTRAINT "TripUpdate_tripId_fkey"
  FOREIGN KEY ("tripId") REFERENCES "Trip"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TripUpdate"
  ADD CONSTRAINT "TripUpdate_driverId_fkey"
  FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
