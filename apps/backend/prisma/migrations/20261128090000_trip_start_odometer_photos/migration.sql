ALTER TABLE "Trip"
  ALTER COLUMN "startOdometer" DROP NOT NULL;

ALTER TABLE "Trip"
  ADD COLUMN "startOdometerPhotoKey" TEXT,
  ADD COLUMN "endOdometerPhotoKey" TEXT;
