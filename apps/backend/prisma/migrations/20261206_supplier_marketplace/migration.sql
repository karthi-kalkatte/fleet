-- CreateEnum
CREATE TYPE "RequirementStatus" AS ENUM ('OPEN', 'AWARDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MarketBidStatus" AS ENUM ('SUBMITTED', 'SELECTED', 'NOT_SELECTED');

-- CreateTable
CREATE TABLE "VehicleRequirement" (
    "id" UUID NOT NULL,
    "requirementNumber" TEXT NOT NULL,
    "fromLocation" TEXT NOT NULL,
    "toLocation" TEXT NOT NULL,
    "vehicleType" TEXT NOT NULL,
    "capacity" TEXT NOT NULL,
    "loadingDate" TIMESTAMP(3) NOT NULL,
    "reportingTime" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "expectedFreight" DECIMAL(12,2),
    "instructions" TEXT,
    "reference" TEXT,
    "status" "RequirementStatus" NOT NULL DEFAULT 'OPEN',
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleRequirement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketBid" (
    "id" UUID NOT NULL,
    "requirementId" UUID NOT NULL,
    "supplierId" UUID NOT NULL,
    "submittedById" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "vehicleNumber" TEXT,
    "availability" TEXT NOT NULL,
    "note" TEXT,
    "status" "MarketBidStatus" NOT NULL DEFAULT 'SUBMITTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketBid_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketAward" (
    "id" UUID NOT NULL,
    "requirementId" UUID NOT NULL,
    "bidId" UUID NOT NULL,
    "supplierId" UUID NOT NULL,
    "awardedById" UUID NOT NULL,
    "freight" DECIMAL(12,2) NOT NULL,
    "vehicleNumber" TEXT NOT NULL,
    "driverName" TEXT,
    "driverPhone" TEXT,
    "awardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketAward_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VehicleRequirement_requirementNumber_key" ON "VehicleRequirement"("requirementNumber");

-- CreateIndex
CREATE INDEX "VehicleRequirement_status_loadingDate_idx" ON "VehicleRequirement"("status", "loadingDate");

-- CreateIndex
CREATE INDEX "MarketBid_supplierId_status_idx" ON "MarketBid"("supplierId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "MarketBid_requirementId_supplierId_key" ON "MarketBid"("requirementId", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketAward_requirementId_key" ON "MarketAward"("requirementId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketAward_bidId_key" ON "MarketAward"("bidId");

-- CreateIndex
CREATE INDEX "MarketAward_supplierId_idx" ON "MarketAward"("supplierId");

-- AddForeignKey
ALTER TABLE "VehicleRequirement" ADD CONSTRAINT "VehicleRequirement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketBid" ADD CONSTRAINT "MarketBid_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "VehicleRequirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketBid" ADD CONSTRAINT "MarketBid_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketBid" ADD CONSTRAINT "MarketBid_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketAward" ADD CONSTRAINT "MarketAward_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "VehicleRequirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketAward" ADD CONSTRAINT "MarketAward_bidId_fkey" FOREIGN KEY ("bidId") REFERENCES "MarketBid"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketAward" ADD CONSTRAINT "MarketAward_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketAward" ADD CONSTRAINT "MarketAward_awardedById_fkey" FOREIGN KEY ("awardedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

