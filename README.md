# Next.js Base

Codebase dasar Next.js (App Router) + Tailwind CSS dengan tiga halaman:

- `/` — welcome
- `/login` — form masuk (UI saja)
- `/register` — form daftar (UI saja)

Form belum terhubung ke logika autentikasi; tambahkan sesuai kebutuhan.

## Menjalankan

```bash
npm install
npm run dev
```

Buka http://localhost:3000.

## Database (PostgreSQL + Docker)

Database jalan lokal pakai Docker (`docker-compose.yml`), aplikasi tetap
jalan di host lewat `npm run dev`.

```bash
cp .env.example .env   # lalu ganti POSTGRES_PASSWORD & samakan di DATABASE_URL/DIRECT_URL
npm run db:up          # start PostgreSQL (port dari POSTGRES_PORT, default 5432)
npm run db:ps          # cek status; tunggu sampai (healthy)
npx prisma migrate dev # buat/terapkan schema pertama kali
npm run dev
```

Perintah lain: `npm run db:logs` (log), `npm run db:down` (stop; data tetap
ada di volume `postgres_data`). Hapus data: `docker compose down -v`.

Koneksi lewat GUI/psql: host `localhost`, port sesuai `POSTGRES_PORT`,
user/db/password sesuai `.env`.

## Seeder akun admin

```bash
# atur ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD di .env (lihat .env.example)
npm run db:seed        # atau: npx prisma db seed
```

`prisma/seed.ts` melakukan upsert berdasarkan `ADMIN_EMAIL` dengan
`role: ADMIN` dan password ter-hash scrypt (format sama dengan
`src/lib/password.ts`), lalu login lewat `/login` seperti biasa — seeder
tidak membuat sesi/cookie. Aman dijalankan ulang: tidak membuat duplikat,
run berikutnya memperbarui nama, password, dan role admin sesuai `.env`.

Catatan: belum ada halaman khusus admin; `role` (`USER`/`ADMIN`) saat ini
penanda di DB sebagai dasar otorisasi nantinya. User hasil `/register`
otomatis mendapat `role: USER`.

## Stack frontend & Manajemen Pengguna

Stack yang direncanakan untuk ERP diterapkan di atas Next.js 16 yang sudah
ada (bukan Vite SPA terpisah, agar Server Actions, Prisma, dan sesi cookie
tetap dipakai; HMR di dev disediakan Turbopack):

- **UI**: Tailwind CSS v4 + komponen ala shadcn/ui di `src/components/ui/`
  (Button, Input, Label, Table, Dialog, DropdownMenu, Badge) + `sonner`
  untuk toast. Tambah komponen baru dengan `npx shadcn@latest add <nama>`
  (konfigurasi di `components.json`).
- **Data**: TanStack Query (`src/components/providers.tsx`) untuk
  caching/sinkronisasi dari Route Handlers; TanStack Table v9
  (`useTable` + `tableFeatures`, lihat `src/features/pengguna/pengguna-table.tsx`)
  untuk sorting, pencarian global, pagination, dan seleksi/hapus massal.
- **Form**: React Hook Form + Zod (`@hookform/resolvers`) dengan schema
  bersama di `src/features/pengguna/schema.ts`, dipakai form sekaligus
  validasi server di API.

Modul pertama: **Manajemen Pengguna** di `/pengguna` (khusus `ADMIN`;
tautan muncul di `/beranda` untuk admin). API-nya
`GET/POST/DELETE /api/pengguna` dan `PATCH/DELETE /api/pengguna/[id]`
(`src/app/api/pengguna/`), dengan guard: hanya admin, email unik,
tidak bisa menghapus/menurunkan akun sendiri, dan harus selalu ada
minimal satu admin.

## MES Helm (dari `contoh/`)

MES produksi helm/windbreaker diport dari `contoh/web` (paritas terhadap
Code.gs asli). Di atas fondasi itu sudah ada dashboard dan form di `/mes`
(produksi, perpindahan, QC, rework & scrap, pengiriman, stok bersama, dan
master data khusus admin); logikanya di `src/features/mes/`.

- **Aturan bisnis**: `src/domain/` — modul TypeScript murni tanpa database
  (`config`, `types`, `util`, `ledger`, `validate`, `pool`, `rs`, `engine`).
  `MesEngine` mengorkestrasi validasi → tulis → log rework/scrap → status PO,
  termasuk anti-duplikat 10 menit, anti-batal bila merusak turunan, FG
  otomatis dari QC 2, dan penanganan scrap. Pengguna tidak pernah mengetik
  ID: form menampilkan label dan ID diisi otomatis server.
- **Skema database**: `prisma/schema.prisma` — model MES berkode string
  (`PRD-001`, `PO-2612-004`, `TRX-000001` dst.: `production_entry`,
  `movement`, `qc_entry`, `finished_good`, `shipment`, `shared_stock`,
  `rework_scrap_log`, `handling_history`, `reason_option`) menggantikan
  skema MES UUID lama dari folder `migrasi/` (database direset:
  `docker compose down -v`, lalu `npm run db:migrate`). Model auth
  (`users`, `roles`, `sessions`, …) dipertahankan apa adanya.
- **Seeder**: `npm run db:seed` membuat admin (`.env`) **dan** data dasar
  MES — proses P01–P10 serta pilihan alasan/penanganan dari
  `RS_DEFAULT` (`src/domain/config.ts`) ke `reason_option`.
- **Data master dari Sheets**: `npm run db:import-master` (setelah
  `db:seed`) memuat produk, pemetaan warna, proses, dan operator dari
  `prisma/data/master.json`. Aman diulang (upsert, tidak menghapus), tetapi
  menimpa perubahan di web pada ID yang sama. Transaksi lama belum diimpor.
- **Impor dari .xlsx**: unduh Google Sheets sebagai `.xlsx` ke `sheet/`, lalu
  `npm run db:import-all` (dry-run) dan `npm run db:import-all -- --commit`
  (setelah `db:import-master`). Memuat PO, transaksi, stok bersama, downtime,
  pengaturan jadwal, kapasitas, hari libur, data harian, dan catatan alasan.
  Aman diulang; data dari sheet menimpa baris dengan ID sama, dan impor batal
  bila ID itu sudah dipakai transaksi lain yang diinput di web. `LOG_AUDIT`
  tidak diimpor.
- **Jadwal & laporan**: hitungan murni di `src/domain/jadwal/` dan
  `src/domain/laporan/`; halaman di `/mes/jadwal`, `/mes/realisasi`,
  `/mes/selisih`, `/mes/riwayat-selisih`, `/mes/laporan`, `/mes/wip`,
  `/mes/laporan-rework-scrap`, `/mes/data-harian`, `/mes/downtime`, dan
  `/mes/pengaturan/*`.
- **Input per tahap** (`/mes/input/*`): port `submitStage` di `src/domain/stage.ts`.
  Buffing/Basecoat/Decal masuk stok bersama, Topcoat mengikat stok ke PO menurut
  peringkat jadwal, Assembly membagi ke PO per ukuran. `/mes/stok-bersama` hanya
  untuk melihat. Acuan paritas direkam dari `sheet/code.gs` asli:
  `TZ=Asia/Jakarta node tests/fixtures/gen_golden_stage.mjs`.
- **Uji paritas**: `npm test` (Vitest, tanpa database) di `tests/` —
  membandingkan ledger, validasi (4.000 kasus acak), dan rantai transaksi
  nyata dengan hasil Code.gs dari fixture golden.

Catatan operasional (database di komputer sendiri): jadwalkan `pg_dump`
harian ke disk lain dan uji restore, pakai UPS dan IP tetap. Waktu disimpan
UTC, ditampilkan Asia/Jakarta. Folder `contoh/` adalah referensi sumber dan
dikecualikan dari typecheck/lint aplikasi.
