# Desain: CI/CD dan deploy MES ke server pabrik

## Maksud

Aplikasi MES berjalan di `192.168.1.168` dan ter-update otomatis setiap ada push
ke `main`, tanpa menyalin file manual.

## Tujuan

- Push ke `main`: typecheck, tes, build image, dan server terpasang versi baru
  dalam beberapa menit.
- Versi yang gagal tes atau gagal build tidak pernah sampai ke server.
- Bisa kembali ke versi sebelumnya dengan satu perintah.
- Login berfungsi lewat HTTPS.

## Bukan tujuan

Server staging, deploy tanpa jeda (zero-downtime), monitoring, dan backup
terjadwal. Backup layak dikerjakan sesudah ini.

## Yang tidak boleh terjadi

- Aplikasi lain di server terganggu (port, container, volume, atau restart Docker).
- Data database hilang karena deploy.
- Rahasia (password, token) masuk ke git atau image. Repo ini publik.
- Akses masuk baru dibuka ke server untuk GitHub.

## Kondisi

Ubuntu 24.04, 2 CPU, RAM 7 GB, Docker 29, user `rsv` (grup `docker` dan `sudo`).
Port 80, 8000, 8001, 8010, 3308, 6379 sudah terpakai. `cloudflared` berjalan
sebagai layanan sistem. `rsv` belum punya login ke GHCR.

## Pendekatan

| | Cara | Untung | Rugi |
|---|---|---|---|
| **A (dipilih)** | GitHub Actions build ke GHCR, server menarik sendiri | Tanpa akses masuk; build tidak membebani server | Jeda 1-2 menit; log deploy di server |
| B | Self-hosted runner di server | Log di GitHub | Berisiko untuk repo publik |
| C | Actions SSH lewat Tailscale | Log di GitHub | Kunci disimpan di GitHub, lebih banyak bagian |

## Rancangan

**Pipeline** (`.github/workflows/deploy.yml`)
- Pull request ke `main`: typecheck, tes, build. Tidak push image.
- Push ke `main`: sama, lalu push `ghcr.io/dikksap/code_base_nextjs` dengan tag
  `latest` dan SHA commit.
- Job tes menjalankan `prisma migrate deploy` ke PostgreSQL 17 kosong, supaya
  migrasi rusak ketahuan sebelum sampai ke server.
- Lint ikut dijalankan hanya jika saat ini sudah lolos.

**Image** (`Dockerfile`, `.dockerignore`): build bertahap. Image berisi aplikasi
hasil build plus Prisma CLI, migrasi, dan script seed/import. `.env`, `sheet/`,
`contoh/` tidak ikut.

**Di server** (`/opt/web/mes`)
- `docker-compose.prod.yml`: `db` (postgres:17-alpine, volume sendiri, port tidak
  dibuka), `migrate` (sekali jalan, `prisma migrate deploy`), `app` (port 3000,
  jalan hanya jika `migrate` sukses, punya healthcheck).
- `.env` dibuat di server, hak akses 600, password acak baru.
- `deploy.sh` dijalankan systemd timer tiap 1 menit: tarik image; jika berubah,
  `docker compose up -d`. Log ke journald.
- Rollback: set `IMAGE_TAG=<sha>` di `.env`, lalu `docker compose up -d`. Selama
  tag dipatok, deploy otomatis berhenti di versi itu. Migrasi database tidak ikut
  mundur.
- Perubahan pada compose atau `deploy.sh` disalin manual ke server (jarang).

**Akses:** subdomain HTTPS lewat Cloudflare Tunnel yang sudah ada, mengarah ke
`localhost:3000`. Aplikasi jadi bisa dibuka dari internet, dilindungi login
aplikasi. Jika tidak diinginkan, batasi dengan Cloudflare Access.

**Data awal** (usulan): database kosong, lalu `db:seed` (admin) dan
`db:import-master`, sekali saja. Data lokal tidak dipindahkan.

## Yang harus Anda lakukan

- Memberi nama subdomain.
- Menambahkan DNS/ingress tunnel (butuh akun Cloudflare dan `sudo`).
- Menjadikan paket GHCR publik sesudah build pertama (isinya dari repo publik),
  atau memberi token `read:packages` untuk server.
- Commit pekerjaan SPK, lalu merge `MES` ke `main`.
- Memasang SSH key dan mengganti password `rsv`.

## Diserahkan ke pelaksana

Bentuk image (standalone Next.js atau penuh), yang harus dicek terhadap
`node_modules/next/dist/docs/` karena proyek memakai `cacheComponents`; apakah
build membutuhkan `DATABASE_URL` tiruan; endpoint healthcheck.

## Selesai jika

Push ke `main` menghasilkan versi baru di subdomain tanpa sentuhan manual, login
berhasil, data tetap ada sesudah deploy ulang, dan aplikasi lain tetap berjalan.
