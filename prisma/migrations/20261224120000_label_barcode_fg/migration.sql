-- CreateTable
CREATE TABLE "label_template" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "header" TEXT NOT NULL DEFAULT '',
    "footer" TEXT NOT NULL DEFAULT '',
    "width_mm" DOUBLE PRECISION NOT NULL,
    "height_mm" DOUBLE PRECISION NOT NULL,
    "accent_color" TEXT NOT NULL DEFAULT '#1f3864',
    "image_url" TEXT NOT NULL DEFAULT '',
    "fields" TEXT[],
    "show_barcode_text" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "label_template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "label_print" (
    "id" SERIAL NOT NULL,
    "fg_id" TEXT NOT NULL,
    "template_id" INTEGER,
    "template_name" TEXT NOT NULL,
    "copies" INTEGER NOT NULL,
    "printed_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "label_print_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fg_scan_log" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "fg_code" TEXT NOT NULL DEFAULT '',
    "fg_id" TEXT,
    "found" BOOLEAN NOT NULL,
    "scanned_by" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fg_scan_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "label_print_fg_id_idx" ON "label_print"("fg_id");

-- CreateIndex
CREATE INDEX "fg_scan_log_created_at_idx" ON "fg_scan_log"("created_at");

-- AddForeignKey
ALTER TABLE "label_print" ADD CONSTRAINT "label_print_fg_id_fkey" FOREIGN KEY ("fg_id") REFERENCES "finished_good"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "label_print" ADD CONSTRAINT "label_print_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "label_template"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fg_scan_log" ADD CONSTRAINT "fg_scan_log_fg_id_fkey" FOREIGN KEY ("fg_id") REFERENCES "finished_good"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Template bawaan: printer label umum 100 x 60 mm, aktif dan jadi default.
INSERT INTO "label_template" ("name", "title", "header", "footer", "width_mm", "height_mm", "accent_color", "image_url", "fields", "show_barcode_text", "active", "is_default", "created_at", "updated_at")
VALUES ('Standar 100 × 60 mm', 'LABEL PRODUK JADI', 'RSV MANUFACTURE', 'Scan barcode untuk memeriksa stok Finished Goods', 100, 60, '#1f3864', '/logo.png', ARRAY['fgId','product','variant','color','size','po','batch','qty','date'], true, true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
