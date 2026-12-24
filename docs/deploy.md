# Deploy MES

Push ke `main` → GitHub Actions menguji dan membangun image
`ghcr.io/dikksap/code_base_nextjs` → server (`192.168.1.168`, `/opt/web/mes`)
mengecek tiap menit, menjalankan migrasi, lalu mengganti container aplikasi.

## Pemasangan pertama

1. Sesudah workflow pertama sukses, jadikan paket GHCR **publik** (GitHub →
   Packages → code_base_nextjs → Package settings). Alternatif: di server,
   `docker login ghcr.io` sebagai `rsv` dengan token `read:packages`.
2. Di server: `sudo install -d -o rsv -g rsv /opt/web/mes`
3. Dari laptop:
   `scp deploy/docker-compose.prod.yml deploy/deploy.sh deploy/.env.example deploy/mes-deploy.* rsv@192.168.1.168:/opt/web/mes/`
4. Di server:

   ```bash
   cd /opt/web/mes
   cp .env.example .env && chmod 600 .env
   nano .env   # ganti semua GANTI; password: openssl rand -hex 24
   sudo cp mes-deploy.service mes-deploy.timer /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now mes-deploy.timer
   journalctl -u mes-deploy -f   # tunggu "memasang ..."
   ```

5. Isi data awal, **sekali saja**:

   ```bash
   docker compose -f docker-compose.prod.yml run --rm migrate npm run db:seed
   docker compose -f docker-compose.prod.yml run --rm migrate npm run db:import-master
   curl http://localhost:3000/api/health   # {"ok":true}
   ```

## Akses lewat HTTPS

Login hanya berfungsi lewat HTTPS (cookie sesi `secure`). Aplikasi hanya
didengarkan di `127.0.0.1:3000`, tidak bisa dibuka langsung dari jaringan lokal.

Halaman `/register` terbuka, dan akun yang baru daftar langsung bisa memakai MES.
Karena itu **buat kebijakan Cloudflare Access** lebih dulu untuk hostname yang
akan dipakai, baru tambahkan hostname itu di Cloudflare Tunnel, mengarah ke
`http://127.0.0.1:3000`.

## Sehari-hari

Perintah dijalankan di `/opt/web/mes`, dengan `-f docker-compose.prod.yml`.

| Keperluan | Perintah |
|---|---|
| Log deploy | `journalctl -u mes-deploy -n 100` |
| Log aplikasi | `docker compose -f docker-compose.prod.yml logs -f app` |
| Status | `docker compose -f docker-compose.prod.yml ps` |
| Setelah mengubah `.env` atau compose | `docker compose -f docker-compose.prod.yml run --rm migrate && docker compose -f docker-compose.prod.yml up -d app` |

Perubahan pada folder `deploy/` tidak ikut otomatis; salin ulang dengan `scp`
(dan `sudo systemctl daemon-reload` bila unit systemd berubah).

## Bila migrasi gagal

Versi lama tetap melayani dan timer terus mencoba. Prisma menandai migrasi itu
gagal (error `P3009` pada percobaan berikutnya), sehingga commit perbaikan saja
tidak cukup:

1. Baca errornya di `journalctl -u mes-deploy`. Periksa apakah ada perubahan
   setengah jadi di database, lalu bereskan.
2. Tandai migrasi itu dibatalkan:
   `docker compose -f docker-compose.prod.yml run --rm migrate npx prisma migrate resolve --rolled-back <nama_migrasi>`
3. Push migrasi yang sudah diperbaiki ke `main`.

## Rollback

1. Isi `IMAGE_TAG=<SHA commit penuh>` di `.env`.
2. `sudo systemctl start mes-deploy`
3. Setelah perbaikan masuk `main`, kembalikan ke `IMAGE_TAG=latest`.

Migrasi database **tidak** ikut mundur. Bila versi lama tidak cocok dengan skema
baru, perbaiki maju dengan commit baru.

## Belum ada

Backup database. Sementara, secara manual:

```bash
docker compose -f docker-compose.prod.yml exec -T db sh -c 'pg_dump -U $POSTGRES_USER $POSTGRES_DB' > mes-$(date +%F).sql
```
