-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'VENDOR';
-- AlterTable
ALTER TABLE "Supplier" ADD COLUMN     "linkedUserId" UUID;
-- CreateIndex
CREATE UNIQUE INDEX "Supplier_linkedUserId_key" ON "Supplier"("linkedUserId");
-- AddForeignKey
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_linkedUserId_fkey" FOREIGN KEY ("linkedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
