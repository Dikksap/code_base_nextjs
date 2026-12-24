-- AlterTable
ALTER TABLE "production_entry" ADD COLUMN     "card_step_id" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "qc_entry" ADD COLUMN     "card_step_id" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "rework_scrap_log" ADD COLUMN     "cause_proc" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "target_proc" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "rework_step" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "card_id" TEXT NOT NULL,
    "proc" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "operator_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL DEFAULT '',
    "qty_ok" INTEGER NOT NULL,
    "qty_rework" INTEGER NOT NULL,
    "qty_scrap" INTEGER NOT NULL,
    "qty_send_back" INTEGER NOT NULL,
    "target_proc" TEXT NOT NULL DEFAULT '',
    "cause_proc" TEXT NOT NULL DEFAULT '',
    "reason" TEXT NOT NULL DEFAULT '',
    "handling" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "status" "RecordStatus" NOT NULL DEFAULT 'AKTIF',

    CONSTRAINT "rework_step_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "rework_step_card_id_idx" ON "rework_step"("card_id");

-- AddForeignKey
ALTER TABLE "rework_step" ADD CONSTRAINT "rework_step_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "rework_scrap_log"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
