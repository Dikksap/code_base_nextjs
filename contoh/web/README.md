# MES Helm (Next.js + Prisma + PostgreSQL)

Tahap 1: fondasi. Isinya model data, mesin aturan produksi (domain TypeScript murni), dan uji paritas
terhadap Code.gs asli. Form dan dashboard Next.js dibangun di tahap berikutnya di atas fondasi ini.

## Isi
- `src/domain/` aturan bisnis murni (tanpa database): ledger, validasi, rework/scrap, engine transaksi.
- `prisma/schema.prisma` model PostgreSQL, `prisma/seed.ts` data proses dan daftar alasan.
- `tests/` Vitest. `parity.test.ts` membandingkan hasil dengan Code.gs asli (4000 kasus acak,
  243 urutan proses, ledger lima PO, rantai nyata 35 langkah). `scenarios.test.ts` skenario tulisan tangan.

## Menjalankan
```
npm install
cp .env.example .env
npm run db:up          # PostgreSQL di Docker, hanya 127.0.0.1
npm run db:migrate     # prisma migrate dev
npm run db:seed
npm test               # uji domain tidak butuh database
```

## Catatan operasional (database di komputer sendiri)
- Port hanya di 127.0.0.1; akses jaringan lewat aplikasi Next.js, bukan langsung ke database.
- Jadwalkan `pg_dump` harian ke disk lain dan uji restore. Pakai UPS dan IP tetap.
- Waktu disimpan UTC, ditampilkan Asia/Jakarta.

## Aturan yang dijaga
Pengguna tidak pernah mengetik atau memilih ID: form menampilkan label (produk, varian, warna, ukuran)
dan ID diisi otomatis oleh server.
