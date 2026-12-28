-- AlterTable
ALTER TABLE "shared_stock" ADD COLUMN     "needs_check" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "pool_check" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "stage" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "base_coat" TEXT NOT NULL,
    "qty_pass" INTEGER NOT NULL,
    "qty_rework" INTEGER NOT NULL,
    "qty_scrap" INTEGER NOT NULL,
    "operator_id" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "status" "RecordStatus" NOT NULL DEFAULT 'AKTIF',

    CONSTRAINT "pool_check_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pool_check_stage_key_idx" ON "pool_check"("stage", "key");
