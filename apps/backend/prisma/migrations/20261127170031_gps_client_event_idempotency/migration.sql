ALTER TABLE "GPSLocation"
ADD COLUMN "clientEventId" UUID;

UPDATE "GPSLocation"
SET "clientEventId" = gen_random_uuid()
WHERE "clientEventId" IS NULL;

ALTER TABLE "GPSLocation"
ALTER COLUMN "clientEventId" SET NOT NULL;

CREATE UNIQUE INDEX "GPSLocation_tripId_clientEventId_key"
ON "GPSLocation"("tripId", "clientEventId");
