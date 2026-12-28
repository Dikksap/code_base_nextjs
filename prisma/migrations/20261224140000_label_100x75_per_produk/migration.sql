-- Template bawaan pindah ke kertas 100 x 75 mm. Label dicetak per produk per
-- unit, jadi Kode FG dan Qty lot tidak lagi tampil secara bawaan.
UPDATE "label_template"
SET "name" = 'Standar 100 × 75 mm',
    "height_mm" = 75,
    "fields" = ARRAY['product','variant','color','size','po','batch','date'],
    "footer" = 'Scan QR untuk memeriksa stok Finished Goods',
    "updated_at" = CURRENT_TIMESTAMP
WHERE "name" = 'Standar 100 × 60 mm' AND "width_mm" = 100 AND "height_mm" = 60;
