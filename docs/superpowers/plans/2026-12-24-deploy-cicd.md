# CI/CD dan Deploy MES Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Push ke `main` otomatis menjadi versi baru MES di `192.168.1.168`.

**Architecture:** GitHub Actions menguji dan membangun image ke GHCR. Systemd timer di server menarik image, menjalankan migrasi, lalu mengganti container aplikasi.

**Tech Stack:** Next.js 16.5.1, Prisma 7, PostgreSQL 17, Docker Compose, GitHub Actions, systemd, vitest.

**Spec:** `docs/superpowers/specs/2026-12-24-deploy-cicd-design.md`

## Global Constraints

- Image: `ghcr.io/dikksap/code_base_nextjs`, tag `latest` dan SHA commit penuh.
- Direktori server `/opt/web/mes`, nama proyek compose `mes`, port host `3000`, database tanpa port host.
- Aplikasi lain di server tidak boleh tersentuh: tanpa restart Docker, tanpa `prune` tanpa filter.
- Rahasia tidak masuk git atau image (repo publik). Password SSH tidak ditulis ke file mana pun.
- Node 24; base image `node:24-bookworm-slim`, `postgres:17-alpine`.
- Baca panduan di `node_modules/next/dist/docs/` sebelum menulis kode Next.js (`AGENTS.md`).
- Commit hanya file milik task; pekerjaan SPK yang belum di-commit jangan ikut.

## Review Focus

- Migrasi gagal: versi lama harus tetap melayani (tes di Task 3).
- Akun daftar mandiri mendapat akses operator MES: jangan buka ke internet tanpa Cloudflare Access (Task 5).
- Server reboot: `db` dan `app` hidup sendiri (Task 2, 5).
- "Hari ini" bergeser karena container memakai UTC: `TZ=Asia/Jakarta` (Task 2).
- Server tidak bisa menarik image (paket GHCR privat): `deploy.sh` harus gagal dengan pesan di journal, aplikasi tetap jalan (Task 3).

---

### Task 1: Endpoint kesehatan

**Files:** Create `src/app/api/health/route.ts`, `tests/health.test.ts`

**Interfaces:** Produces `GET(): Promise<Response>` di `/api/health`, tanpa login.

- [ ] **Step 1: Tulis tes** dengan `vi.mock("@/lib/db")` (dan `connection` dari `next/server` bila dipakai):
  - `it("200 bila database menjawab")`: status `200`, body `{ ok: true }`.
  - `it("503 bila database gagal")`: query melempar; status `503`, body tepat `{ ok: false }` (tanpa pesan error).
- [ ] **Step 2:** `npx vitest run tests/health.test.ts` → FAIL (modul belum ada).
- [ ] **Step 3: Implementasi** `GET` dengan `db.$queryRaw\`SELECT 1\``. Route harus dinamis di bawah `cacheComponents` (cek dokumen Route Handlers), tidak diprerender saat build.
- [ ] **Step 4:** `npx vitest run tests/health.test.ts` → PASS; `npm run typecheck` → tanpa error.
- [ ] **Step 5: Commit** `feat(deploy): endpoint kesehatan`.

### Task 2: Image dan compose produksi

**Files:** Create `Dockerfile`, `.dockerignore`, `deploy/docker-compose.prod.yml`, `deploy/.env.example`

**Interfaces:** Produces service `db`, `app`, `migrate` (profile `tools`); variabel `IMAGE_TAG` (default `latest`); perintah `docker compose run --rm migrate [perintah lain]`.

- [ ] **Step 1: `.dockerignore`**: `.git`, `node_modules`, `.next`, `.env*`, `.superpowers`, `docs`, `/contoh`, `/sheet`, `/migrasi`, `Logo.png`. `prisma/migrations` dan `prisma/data` harus tetap ikut.
- [ ] **Step 2: `Dockerfile`** bertahap: `npm ci` (termasuk devDependencies; `prisma/` dan `prisma.config.ts` disalin dulu karena `postinstall`), `npm run build` dengan `DATABASE_URL` tiruan sebagai `ARG`, image akhir membawa aplikasi + `node_modules`, `USER node`, `CMD ["npm","start"]`, `EXPOSE 3000`. Tanpa `output: "standalone"` karena seed/import butuh `src/` dan Prisma CLI.
- [ ] **Step 3: Compose**: `name: mes`; `db` dengan volume `postgres_data`, healthcheck `pg_isready`, `restart: unless-stopped`; `app` image `ghcr.io/dikksap/code_base_nextjs:${IMAGE_TAG:-latest}`, `"3000:3000"`, `env_file: .env`, `TZ=Asia/Jakarta`, `restart: unless-stopped`, `depends_on db: service_healthy`, healthcheck ke `/api/health` memakai `node -e "fetch(...)"`; `migrate` image sama, `npx prisma migrate deploy`.
- [ ] **Step 4: `.env.example`**: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL` (host `db`), `DIRECT_URL` (sama), `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `IMAGE_TAG`. Tulis bahwa password harus hex (`openssl rand -hex 24`) supaya aman di URL.
- [ ] **Step 5: Uji lokal.** `docker build -t ghcr.io/dikksap/code_base_nextjs:local .` sukses. Di salinan `deploy/` di scratchpad dengan `.env` uji, `IMAGE_TAG=local`, `-p mes-uji`: `up -d db`, `run --rm migrate`, `run --rm migrate npm run db:seed`, `run --rm migrate npm run db:import-master`, `up -d app`.
  Expected: `curl localhost:3000/api/health` → `{"ok":true}`; `/login` → 200.
  `docker run --rm <image> sh -c 'ls -a; ls sheet contoh'` tidak menemukan `.env`, `sheet`, `contoh`. Bersihkan dengan `down -v` pada proyek `mes-uji` saja.
- [ ] **Step 6: Commit** `feat(deploy): image dan compose produksi`.

### Task 3: Script dan timer deploy

**Files:** Create `deploy/deploy.sh`, `deploy/mes-deploy.service`, `deploy/mes-deploy.timer`, `tests/deploy.test.ts`

**Interfaces:** Consumes compose Task 2. `deploy.sh` bekerja di direktorinya sendiri, exit `0` bila tidak ada perubahan atau sukses.

- [ ] **Step 1: Tulis tes** yang menjalankan `bash deploy/deploy.sh` dengan `docker` palsu di `PATH` (mencatat argumen; image ID dan kode keluar diatur lewat env):
  - `it("tidak melakukan apa-apa bila image sama")`: log tanpa `run` dan tanpa `up -d app`; exit 0.
  - `it("migrasi dulu, baru ganti aplikasi")`: image baru; `run --rm migrate` tercatat sebelum `up -d app`; exit 0.
  - `it("aplikasi lama tetap bila migrasi gagal")`: exit ≠ 0; tidak ada `up -d app`.
  - `it("aplikasi lama tetap bila pull gagal")`: exit ≠ 0; tidak ada `run`, tidak ada `up`.
  - `it("memasang aplikasi bila belum ada container")`: migrasi lalu `up -d app`.
- [ ] **Step 2:** `npx vitest run tests/deploy.test.ts` → FAIL.
- [ ] **Step 3: Tulis `deploy.sh`**: `set -euo pipefail`; `flock` non-blocking; `up -d --wait db`; `pull app`; bandingkan image ID container `app` yang jalan dengan image ID tag terpasang; bila beda: `run --rm migrate`, `up -d app`, lalu `docker image prune -f --filter label=org.opencontainers.image.source=https://github.com/Dikksap/code_base_nextjs`.
- [ ] **Step 4: Unit systemd**: service `Type=oneshot`, `User=rsv`, `ExecStart=/opt/web/mes/deploy.sh`, `After=docker.service network-online.target`; timer `OnBootSec=1min`, `OnUnitInactiveSec=1min`, `WantedBy=timers.target`.
- [ ] **Step 5:** `npx vitest run tests/deploy.test.ts` → 5 PASS.
- [ ] **Step 6: Commit** (`deploy.sh` executable) `feat(deploy): deploy otomatis di server`.

### Task 4: Workflow GitHub Actions

**Files:** Create `.github/workflows/deploy.yml`

- [ ] **Step 1: Tulis workflow**: trigger `pull_request` dan `push` ke `main`; `concurrency` per ref.
  - Job `check` (Node 24, service `postgres:17-alpine`): `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npx prisma migrate deploy`.
  - Job `image` (`needs: check`, `permissions: contents: read, packages: write`): `docker/build-push-action@v6` dengan label `org.opencontainers.image.source`; login dan `push` hanya bila event `push`; tag `latest` dan `${{ github.sha }}`.
- [ ] **Step 2:** `docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint` → tanpa temuan.
- [ ] **Step 3: Commit** `ci: tes, build image, dan push ke GHCR`.

### Task 5: Pemasangan server dan deploy pertama

**Files:** Create `docs/deploy.md` (pasang, cek log `journalctl -u mes-deploy`, rollback dengan `IMAGE_TAG`, migrasi tidak ikut mundur, salin ulang file `deploy/`, seed/import).

- [ ] **Step 1:** Tulis `docs/deploy.md`, commit `docs: panduan deploy`.
- [ ] **Step 2: Minta persetujuan**, lalu merge ke `main` dan push. Pastikan user sudah memutuskan soal pekerjaan SPK. Expected: `gh run watch` hijau.
- [ ] **Step 3: User** menjadikan paket GHCR publik (atau `docker login ghcr.io` di server dengan token `read:packages`).
- [ ] **Step 4:** Di server: buat `/opt/web/mes` (milik `rsv`), salin `deploy/*`, buat `.env` (mode 600, password acak), pasang unit systemd, `systemctl enable --now mes-deploy.timer`. Catat `docker ps` sebelum dan sesudah: container lain tidak berubah.
- [ ] **Step 5:** Setelah deploy pertama, sekali saja: `docker compose run --rm migrate npm run db:seed` dan `... db:import-master`. Expected: di server, `curl http://127.0.0.1:3000/api/health` → `{"ok":true}`.
- [ ] **Step 6: User** menambah ingress + DNS tunnel ke `http://127.0.0.1:3000`, dengan kebijakan Cloudflare Access pada subdomain itu. Expected: login admin berhasil lewat HTTPS.
- [ ] **Step 7:** Push perubahan kecil; dalam beberapa menit image `app` berganti, data tetap ada. Setelah reboot (bila user mengizinkan), `app` hidup sendiri; selain itu cek `restart` policy.
