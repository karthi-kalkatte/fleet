-- AlterTable Trip
ALTER TABLE "Trip" ADD COLUMN "vendorId" UUID,
  ADD COLUMN "scheduledDate" TIMESTAMP(3),
  ADD COLUMN "vehicleType" TEXT,
  ADD COLUMN "freightCharges" DECIMAL(12,2),
  ADD COLUMN "loadingCharges" DECIMAL(12,2),
  ADD COLUMN "unloadingCharges" DECIMAL(12,2),
  ADD COLUMN "podDocKey" TEXT,
  ADD COLUMN "lrNumber" TEXT,
  ADD COLUMN "lrDetails" JSONB;

-- AlterTable Customer
ALTER TABLE "Customer" ADD COLUMN "pincode" TEXT,
  ADD COLUMN "pan" TEXT;

-- AlterTable Supplier
ALTER TABLE "Supplier" ADD COLUMN "pincode" TEXT,
  ADD COLUMN "pan" TEXT,
  ADD COLUMN "bankName" TEXT,
  ADD COLUMN "bankAccount" TEXT,
  ADD COLUMN "bankIfsc" TEXT,
  ADD COLUMN "vendorCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Trip_lrNumber_key" ON "Trip"("lrNumber");
CREATE UNIQUE INDEX "Supplier_vendorCode_key" ON "Supplier"("vendorCode");

-- AddForeignKey
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_vendorId_fkey"
  FOREIGN KEY ("vendorId") REFERENCES "Supplier"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "VehicleType" AS ENUM ('OPEN','CLOSED','FLATBED','TANKER','REFRIGERATED','CONTAINER','TRAILER','OTHER');
EXCEPTION WHEN duplicate_object THEN null;
END $$;
