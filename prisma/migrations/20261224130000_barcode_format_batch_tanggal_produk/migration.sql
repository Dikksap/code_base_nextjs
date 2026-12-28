-- Barcode label format baru: {batch}-{tanggal YYYYMMDD}-{kodeProduk}-{angka urut}.
-- Angka per (tanggal, kode produk) disimpan di fg_barcode_counter;
-- tanggal baru mulai lagi dari 001. Cetakan lama (barcodes kosong) tidak
-- dihitung mundur — nomor mulai dari awal terhitung sejak migrasi ini.

-- CreateTable
CREATE TABLE "fg_barcode_counter" (
    "date" TEXT NOT NULL,
    "product_code" TEXT NOT NULL,
    "last_seq" INTEGER NOT NULL,

    CONSTRAINT "fg_barcode_counter_pkey" PRIMARY KEY ("date", "product_code")
);

-- AlterTable
ALTER TABLE "label_print" ADD COLUMN "barcodes" TEXT[] NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "fg_scan_log" ADD COLUMN "barcode" TEXT NOT NULL DEFAULT '';
