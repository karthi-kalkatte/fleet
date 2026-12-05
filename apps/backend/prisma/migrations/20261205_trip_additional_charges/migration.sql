CREATE TYPE "AdditionalChargeType" AS ENUM ('LOADING', 'UNLOADING', 'HAMALI', 'OTHER');

-- CreateTable
CREATE TABLE "TripCharge" (
    "id" UUID NOT NULL,
    "tripId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "type" "AdditionalChargeType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "description" TEXT,
    "chargedOn" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripCharge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TripCharge_tripId_idx" ON "TripCharge"("tripId");

-- AddForeignKey
ALTER TABLE "TripCharge" ADD CONSTRAINT "TripCharge_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripCharge" ADD CONSTRAINT "TripCharge_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

