-- CreateEnum
CREATE TYPE "RecordStatus" AS ENUM ('AKTIF', 'VOID');

-- CreateEnum
CREATE TYPE "PoStatus" AS ENUM ('Draft', 'Released', 'In Progress', 'Completed', 'Cancelled');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('NORMAL', 'REWORK', 'RETURN');

-- CreateEnum
CREATE TYPE "QcStage" AS ENUM ('QC 1', 'QC 2');

-- CreateEnum
CREATE TYPE "RsKind" AS ENUM ('Rework', 'Scrap');

-- CreateEnum
CREATE TYPE "ReasonKind" AS ENUM ('REWORK_REASON', 'REWORK_HANDLING', 'SCRAP_REASON', 'SCRAP_HANDLING');

-- CreateTable
CREATE TABLE "product" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "variant" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "size" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "process" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "process_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operator" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "process_id" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "operator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "color" (
    "id" SERIAL NOT NULL,
    "product_name" TEXT NOT NULL,
    "variant" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "base_coat" TEXT NOT NULL,
    "decal_group" TEXT NOT NULL,

    CONSTRAINT "color_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_order" (
    "id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "target" INTEGER NOT NULL,
    "status" "PoStatus" NOT NULL DEFAULT 'Draft',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "production_order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_entry" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "po_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "process_id" TEXT NOT NULL,
    "operator_id" TEXT NOT NULL,
    "qty_input" INTEGER NOT NULL,
    "qty_ok" INTEGER NOT NULL,
    "qty_rework" INTEGER NOT NULL,
    "qty_scrap" INTEGER NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "status" "RecordStatus" NOT NULL DEFAULT 'AKTIF',

    CONSTRAINT "production_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movement" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "po_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "from_process" TEXT NOT NULL,
    "to_process" TEXT NOT NULL,
    "type" "MovementType" NOT NULL,
    "qty" INTEGER NOT NULL,
    "ref_id" TEXT NOT NULL,
    "operator_id" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "status" "RecordStatus" NOT NULL DEFAULT 'AKTIF',

    CONSTRAINT "movement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qc_entry" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "po_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "stage" "QcStage" NOT NULL,
    "ref_id" TEXT NOT NULL,
    "qty_check" INTEGER NOT NULL,
    "qty_pass" INTEGER NOT NULL,
    "qty_rework" INTEGER NOT NULL,
    "qty_scrap" INTEGER NOT NULL,
    "operator_id" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "status" "RecordStatus" NOT NULL DEFAULT 'AKTIF',

    CONSTRAINT "qc_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finished_good" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "po_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "qty_fg" INTEGER NOT NULL,
    "ref_qc_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "status" "RecordStatus" NOT NULL DEFAULT 'AKTIF',

    CONSTRAINT "finished_good_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipment" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "fg_id" TEXT NOT NULL,
    "po_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "destination" TEXT NOT NULL,
    "doc_ref" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "status" "RecordStatus" NOT NULL DEFAULT 'AKTIF',

    CONSTRAINT "shipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shared_stock" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "stage" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "base_coat" TEXT NOT NULL,
    "qty_input" INTEGER NOT NULL,
    "qty_ok" INTEGER NOT NULL,
    "qty_scrap" INTEGER NOT NULL,
    "operator_id" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "status" "RecordStatus" NOT NULL DEFAULT 'AKTIF',

    CONSTRAINT "shared_stock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rework_scrap_log" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "kind" "RsKind" NOT NULL,
    "stage" TEXT NOT NULL,
    "po_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "ref_id" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "handling" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "operator_id" TEXT NOT NULL,
    "status" "RecordStatus" NOT NULL DEFAULT 'AKTIF',

    CONSTRAINT "rework_scrap_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "handling_history" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "rs_id" TEXT NOT NULL,
    "qty_done" INTEGER NOT NULL,
    "result" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "operator_id" TEXT NOT NULL,
    "ref_movement_id" TEXT NOT NULL DEFAULT '',
    "status" "RecordStatus" NOT NULL DEFAULT 'AKTIF',

    CONSTRAINT "handling_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reason_option" (
    "id" SERIAL NOT NULL,
    "kind" "ReasonKind" NOT NULL,
    "label" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "reason_option_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "downtime" (
    "id" SERIAL NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "process_id" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "cause" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "downtime_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" SERIAL NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor" TEXT NOT NULL DEFAULT '',
    "action" TEXT NOT NULL,
    "record" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "email" VARCHAR(190) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" TEXT,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL,
    "permission_code" VARCHAR(100) NOT NULL,
    "description" TEXT,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("user_id","role_id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "color_product_name_variant_color_key" ON "color"("product_name", "variant", "color");

-- CreateIndex
CREATE INDEX "production_order_batch_id_idx" ON "production_order"("batch_id");

-- CreateIndex
CREATE INDEX "production_entry_po_id_process_id_idx" ON "production_entry"("po_id", "process_id");

-- CreateIndex
CREATE INDEX "production_entry_at_idx" ON "production_entry"("at");

-- CreateIndex
CREATE INDEX "movement_po_id_idx" ON "movement"("po_id");

-- CreateIndex
CREATE INDEX "movement_ref_id_idx" ON "movement"("ref_id");

-- CreateIndex
CREATE INDEX "qc_entry_po_id_stage_idx" ON "qc_entry"("po_id", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "finished_good_ref_qc_id_key" ON "finished_good"("ref_qc_id");

-- CreateIndex
CREATE INDEX "shared_stock_stage_key_idx" ON "shared_stock"("stage", "key");

-- CreateIndex
CREATE INDEX "rework_scrap_log_kind_status_idx" ON "rework_scrap_log"("kind", "status");

-- CreateIndex
CREATE INDEX "rework_scrap_log_ref_id_idx" ON "rework_scrap_log"("ref_id");

-- CreateIndex
CREATE UNIQUE INDEX "reason_option_kind_label_key" ON "reason_option"("kind", "label");

-- CreateIndex
CREATE INDEX "audit_log_record_idx" ON "audit_log"("record");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_permission_code_key" ON "permissions"("permission_code");

-- AddForeignKey
ALTER TABLE "operator" ADD CONSTRAINT "operator_process_id_fkey" FOREIGN KEY ("process_id") REFERENCES "process"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_order" ADD CONSTRAINT "production_order_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_entry" ADD CONSTRAINT "production_entry_po_id_fkey" FOREIGN KEY ("po_id") REFERENCES "production_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movement" ADD CONSTRAINT "movement_po_id_fkey" FOREIGN KEY ("po_id") REFERENCES "production_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qc_entry" ADD CONSTRAINT "qc_entry_po_id_fkey" FOREIGN KEY ("po_id") REFERENCES "production_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finished_good" ADD CONSTRAINT "finished_good_po_id_fkey" FOREIGN KEY ("po_id") REFERENCES "production_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment" ADD CONSTRAINT "shipment_fg_id_fkey" FOREIGN KEY ("fg_id") REFERENCES "finished_good"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "handling_history" ADD CONSTRAINT "handling_history_rs_id_fkey" FOREIGN KEY ("rs_id") REFERENCES "rework_scrap_log"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
