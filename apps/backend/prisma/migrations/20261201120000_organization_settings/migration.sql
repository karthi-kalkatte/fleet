-- CreateTable
CREATE TABLE "OrganizationSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT,
    "tagline" TEXT,
    "logoKey" TEXT,
    "targetFuelEfficiency" DECIMAL(8,2) NOT NULL DEFAULT 5.80,
    "targetMileageLabel" TEXT NOT NULL DEFAULT 'KM/L',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganizationSettings_pkey" PRIMARY KEY ("id")
);
