# MES RSV Helmet — Database Schema

Isi:
- `schema.prisma`: model Prisma untuk 35 tabel.
- `integrity_constraints.sql`: CHECK constraints PostgreSQL dan catatan aturan lintas-record.

## Catatan sebelum dipakai
1. Schema ini adalah fondasi database, bukan keseluruhan aplikasi.
2. Relasi FK didefinisikan di Prisma; constraint kuantitas dan aturan sumber tunggal ditambahkan melalui SQL.
3. Aturan saldo kumulatif (WIP, alokasi stok bersama, dan pengiriman) harus dilakukan dalam database transaction dengan row lock.
4. Jalankan validasi Prisma dan sesuaikan versi generator dengan versi Prisma yang dipakai proyek.

## Validasi
```bash
pnpm prisma format
pnpm prisma validate
pnpm prisma migrate dev --name init_mes
```

Setelah tabel terbentuk, masukkan constraint tambahan dari `integrity_constraints.sql` ke migration SQL Prisma sebelum deployment.
