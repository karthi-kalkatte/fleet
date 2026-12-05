CREATE TYPE "DriverDocumentType" AS ENUM (
    'PROFILE_PHOTO',
    'DRIVING_LICENSE',
    'IDENTITY',
    'ADDRESS_PROOF',
    'OTHER'
);

CREATE TYPE "DriverDocumentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TYPE "ProfileChangeRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "DriverDocument" (
    "id" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "type" "DriverDocumentType" NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "status" "DriverDocumentStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DriverDocument_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DriverProfileChangeRequest" (
    "id" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "requestedChanges" JSONB NOT NULL,
    "status" "ProfileChangeRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DriverProfileChangeRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DriverDocument_storageKey_key" ON "DriverDocument"("storageKey");
CREATE INDEX "DriverDocument_driverId_type_createdAt_idx" ON "DriverDocument"("driverId", "type", "createdAt");
CREATE INDEX "DriverDocument_status_createdAt_idx" ON "DriverDocument"("status", "createdAt");
CREATE INDEX "DriverProfileChangeRequest_driverId_status_createdAt_idx" ON "DriverProfileChangeRequest"("driverId", "status", "createdAt");

ALTER TABLE "DriverDocument" ADD CONSTRAINT "DriverDocument_driverId_fkey"
    FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DriverDocument" ADD CONSTRAINT "DriverDocument_reviewedById_fkey"
    FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DriverProfileChangeRequest" ADD CONSTRAINT "DriverProfileChangeRequest_driverId_fkey"
    FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DriverProfileChangeRequest" ADD CONSTRAINT "DriverProfileChangeRequest_reviewedById_fkey"
    FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
