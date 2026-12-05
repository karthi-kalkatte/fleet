-- CreateEnum
CREATE TYPE "ClaimType" AS ENUM ('LOADING_HALTING', 'UNLOADING_HALTING', 'LOADING_CHARGES', 'UNLOADING_CHARGES', 'OTHER');

-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "SupplierPayment" ADD COLUMN     "tripId" UUID;

-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "lrConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "lrSubmittedAt" TIMESTAMP(3),
ADD COLUMN     "podConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "podSubmittedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "TripClaim" (
    "id" UUID NOT NULL,
    "tripId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "type" "ClaimType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "description" TEXT,
    "status" "ClaimStatus" NOT NULL DEFAULT 'PENDING',
    "reviewNote" TEXT,
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripClaim_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TripClaim_tripId_status_idx" ON "TripClaim"("tripId", "status");

-- CreateIndex
CREATE INDEX "SupplierPayment_tripId_idx" ON "SupplierPayment"("tripId");

-- AddForeignKey
ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripClaim" ADD CONSTRAINT "TripClaim_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripClaim" ADD CONSTRAINT "TripClaim_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripClaim" ADD CONSTRAINT "TripClaim_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

