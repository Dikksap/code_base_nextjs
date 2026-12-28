# Serah Terima Berperiksa dan Papan Posisi Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Divisi penerima memeriksa hasil divisi sebelumnya (Buffing, Basecoat, Decal), dan satu papan menunjukkan posisi batok per divisi.

**Architecture:** Baris stok bersama baru ditandai `needsCheck` dan baru bisa dipakai setelah ada baris `pool_check`. Rework dari pemeriksaan menjadi kartu rework yang sudah ada dengan `poId` kosong; titik tolakannya adalah divisi pemeriksa, sehingga lipatan kartu di `rework.ts` dipakai apa adanya. Papan adalah halaman server yang memuat ulang tiap 10 detik.

**Tech Stack:** Next.js 16.5.1 (`cacheComponents`), Prisma 7, PostgreSQL 17, Zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-27-serah-terima-papan-posisi-design.md`

## Global Constraints

- Sebelum Task 1: pekerjaan barcode yang belum di-commit di branch `barcode` harus sudah di-commit (ia mengubah `prisma/schema.prisma`, `reset.ts`, `mes-nav.tsx`). Jangan mulai tanpa itu.
- Baca panduan di `node_modules/next/dist/docs/` sebelum menulis kode Next.js (`AGENTS.md`).
- Aturan bisnis di `src/domain/` (murni, tanpa database). Teks layar dan pesan galat berbahasa Indonesia.
- Tidak ada penghapusan baris; pembatalan menandai `VOID`.
- Simpan ganda yang sama persis dalam `DUP_WINDOW_MIN` (10) menit ditolak.
- Stok bersama yang sudah ada saat dipasang dianggap sudah lolos.
- Pesan hasil `runStage` tidak berubah (diuji paritas dengan Code.gs).
- Hak akses per divisi, QR, dan deploy tidak dikerjakan.
- Sebelum rencana ini: 130 tes lolos. Tiap task selesai bila `npm test` dan `npm run typecheck` lolos.
- Commit hanya berkas milik task itu.

## Review Focus

1. Batok yang menunggu diperiksa atau sedang rework harus dihitung saat membatasi Buffing dan Decal, agar tidak diproduksi berlebih (Task 2).
2. Stok lama (`needsCheck` false) tetap bisa dipakai dan tidak muncul sebagai menunggu (Task 2).
3. Membatalkan pemeriksaan yang hasil lolosnya sudah dipakai harus ditolak (Task 3).
4. Operator divisi lain tidak boleh memeriksa (Task 3).
5. Batok yang ditolak lagi saat diperiksa ulang tidak boleh hilang atau terhitung dua kali (Task 4).

---

## Tipe bersama

```ts
// src/domain/types.ts
export type PoolStage = 'Buffing' | 'Basecoat' | 'Decal';
// PoolRow mendapat: needsCheck?: boolean
export interface PoolCheckRow extends Base { stage: PoolStage; key: string; baseCoat: string; qtyPass: number; qtyRework: number; qtyScrap: number; operatorId: string; note: string }
// Snapshot mendapat: checks: PoolCheckRow[]
```

`stage` pada `PoolCheckRow` adalah divisi **pembuat**. Pemeriksanya: `CHECKER: Record<PoolStage, string> = { Buffing: P.BASECOAT, Basecoat: P.DECAL, Decal: P.TOPCOAT }` di `src/domain/pool.ts`.

Kartu stok bersama: `isPoolCard(r) = isCard(r) && r.poId === ''`, `r.stage` = nama divisi pemeriksa, `r.refId` = ID `pool_check`.

---

### Task 1: Model data dan snapshot

**Files:**
- Modify: `prisma/schema.prisma`, `src/domain/types.ts`, `src/domain/config.ts`, `src/domain/ledger.ts` (`cloneSnap`), `src/features/mes/snapshot.ts`, `src/features/mes/reset.ts`
- Modify (tambah `checks: []`): `tests/helpers/adapter.ts`, `tests/helpers/rework.ts`, `tests/stage.test.ts`, tes lain yang ditandai `npm run typecheck`
- Test: `tests/snapshot-clone.test.ts`

**Interfaces:**
- Produces: tipe di atas; `ID_PREFIX.check = 'PRK'`; model Prisma `PoolCheck` (`db.poolCheck`).

- [ ] **Step 1:** Tambah tes: `cloneSnap` menyalin `checks`; mengubah `status` di salinan tidak mengubah asal. Jalankan `npx vitest run tests/snapshot-clone.test.ts`, harapkan FAIL.
- [ ] **Step 2:** Tambah tipe, `ID_PREFIX.check`, dan `checks` di `cloneSnap`.
- [ ] **Step 3:** Skema: `SharedStock.needsCheck Boolean @default(false) @map("needs_check")`; model `PoolCheck` (`@@map("pool_check")`, kolom mengikuti `PoolCheckRow`, `at`, `status RecordStatus @default(AKTIF)`, `@@index([stage, key])`). Jalankan `npm run db:up` lalu `npx prisma migrate dev --name serah_terima`.
- [ ] **Step 4:** `loadSnapshot` memuat `checks` (urut `at`, `id`) dan `needsCheck`; `persistDelta` menulis keduanya dan perubahan status `checks`. `RESET_TABLES` mendapat `["poolCheck", "Pemeriksaan serah terima"]` sebelum `sharedStock`.
- [ ] **Step 5:** `npm test && npm run typecheck`, harapkan lolos. Commit `feat(serah-terima): model pemeriksaan stok bersama`.

---

### Task 2: Saldo hanya dari yang lolos

**Files:**
- Modify: `src/domain/pool.ts`, `src/domain/stage.ts`, dan semua pemanggil `poolStock` (`laporan/dashboard.ts`, `laporan/monitoring.ts`, `laporan/produksi.ts`, `features/mes/validate-extras.ts`)
- Create: `tests/helpers/pool.ts`, `tests/serah-terima.test.ts`
- Modify: `tests/stage.test.ts`

**Interfaces:**
- Produces:
  - `poolStock(S: Snapshot): PoolStock` (argumen berubah dari `PoolRow[]`)
  - `interface PoolLot { stage: PoolStage; key: string; baseCoat: string; qty: number; oldestAt: Date }`
  - `poolWaiting(S): PoolLot[]` — belum diperiksa, per (stage, key), yang masuk dulu dianggap diperiksa dulu
  - `poolHeld(S, stage?: PoolStage, key?: string): number` — menunggu + unit kartu stok bersama yang masih terbuka
  - `poolOutput(S): { timestamp: Date; stage: PoolStage; key: string; qty: number }[]` — baris `!needsCheck` (`qtyOk`), `qtyPass` pemeriksaan, dan `qtyOk` langkah kartu stok bersama di titik periksa
- Produces (tes): `tests/helpers/pool.ts` mengekspor `newEngine(): MesEngine` (satu PO target 100, Helm Solid Black Doff, operator `OP-00N` di `P0N`), `W: ColorMap` (cat `White`, decal `DG1`), `stage(eng, proc, over)`, dan `passAll(eng)` yang menambah `PoolCheckRow` lolos penuh untuk setiap `poolWaiting`.

- [ ] **Step 1: Tes gagal** di `tests/serah-terima.test.ts`:

```ts
it('hasil Buffing belum bisa dipakai sebelum diperiksa, tetapi mengurangi kebutuhan', () => {
  const eng = newEngine();
  expect(stage(eng, 'P01', { qty: 72 }).errors).toEqual([]);
  expect(eng.S.pool.at(-1)!.needsCheck).toBe(true);
  expect(poolStock(eng.S).buf).toBe(0);
  expect(poolWaiting(eng.S)).toMatchObject([{ stage: 'Buffing', key: '', qty: 72 }]);
  expect(stageOptions(eng.S, W, 'P01').sisa).toBe(28);
  expect(stage(eng, 'P02', { pick: 'White', qty: 72 }).errors[0]).toContain('(0 pcs)');
});

it('stok lama tanpa needsCheck langsung bisa dipakai', () => {
  const eng = newEngine();
  eng.S.pool.push({ id: 'POOL-000001', stage: 'Buffing', key: '', baseCoat: '', qtyInput: 10, qtyOk: 10, qtyScrap: 0, operatorId: 'OP-001', note: '', status: 'AKTIF', timestamp: new Date('2026-12-01T00:00:00Z') });
  expect([poolStock(eng.S).buf, poolWaiting(eng.S)]).toEqual([10, []]);
});

it('setelah lolos, stok bisa dipakai', () => {
  const eng = newEngine();
  stage(eng, 'P01', { qty: 72 });
  passAll(eng);
  expect(stage(eng, 'P02', { pick: 'White', qty: 72 }).errors).toEqual([]);
});
```

- [ ] **Step 2:** `npx vitest run tests/serah-terima.test.ts`, harapkan FAIL.
- [ ] **Step 3:** Implementasi fungsi di `pool.ts`; saldo = jumlah `poolOutput` tahap itu dikurangi pemakaian tahap berikutnya. `planStage` memberi `needsCheck: true` pada baris Buffing/Basecoat/Decal (bukan Topcoat).
- [ ] **Step 4:** Batas kebutuhan ikut mengurangi `poolHeld`: Buffing (`stageOptions` P01 dan `planStage`) `openDemand - poolUnits(st) - poolHeld(S)`; Decal (P03, keduanya) `demandForDecal - st.decal[key] - poolHeld(S, 'Decal', key)`.
- [ ] **Step 5:** Di `tests/stage.test.ts`, panggil `passAll(eng)` setelah setiap `runStage` yang berhasil. Nilai golden tidak diubah.
- [ ] **Step 6:** `npm test && npm run typecheck`. Commit `feat(serah-terima): stok bersama baru dipakai setelah lolos periksa`.

---

### Task 3: Periksa terima dan pembatalannya

**Files:**
- Create: `src/domain/check.ts`
- Modify: `src/domain/engine.ts`, `src/domain/rework.ts`, `src/features/mes/transactions.ts`, `schema.ts`, `actions.ts`, `cancel-button.tsx`
- Test: `tests/serah-terima.test.ts`

**Interfaces:**
- Produces:
  - `interface CheckInput { stage: PoolStage; key: string; operatorId: string; qtyPass: number; qtyRework: number; qtyScrap: number; causeProc?: string; targetProc?: string; reason?: string; handling?: string; scrapReason?: string; scrapHandling?: string; note?: string; tanggal?: string }`
  - `MesEngine.submitCheck(d: CheckInput): Result` (badan di `check.ts`)
  - `poolCauses(stage: PoolStage): string[]` → Buffing `['P01']`, Basecoat `['P01','P02']`, Decal `['P01','P02','P03']`
  - `submitCheckTx(input, actor)`, `submitCheckAction(input)`, `CancelKind` mendapat `'check'`
  - `REJECT_AT` mendapat `Basecoat: P.BASECOAT`, `Decal: P.DECAL`

- [ ] **Step 1: Tes gagal:**

```ts
const reasons = { reason: 'Cat tidak rata', handling: 'Amplas ulang' };
function atDecal() {            // 72 lolos Buffing, 72 selesai Basecoat, belum diperiksa Decal
  const eng = newEngine();
  stage(eng, 'P01', { qty: 72 }); passAll(eng);
  stage(eng, 'P02', { pick: 'White', qty: 72 });
  return eng;
}
const check = (eng: MesEngine, over: Partial<CheckInput> = {}) => eng.submitCheck({
  stage: 'Basecoat', key: 'White', operatorId: 'OP-003', qtyPass: 50, qtyRework: 22, qtyScrap: 0, targetProc: 'P01', ...reasons, ...over,
});

it('72: lolos 50, 22 kembali ke Buffing', () => {
  const eng = atDecal();
  expect(check(eng).errors).toEqual([]);
  expect(poolStock(eng.S).cat.White).toBe(50);
  expect(poolWaiting(eng.S)).toEqual([]);
  const card = eng.S.rs.find((r) => r.kind === 'Rework')!;
  expect(card).toMatchObject({ poId: '', stage: 'Decal', causeProc: 'P02', targetProc: 'P01', qty: 22 });
  expect(cardLots(eng.S, card)).toMatchObject([{ proc: 'P01', qty: 22 }]);
  expect(poolHeld(eng.S)).toBe(22);
});
```

Tambah tes, masing-masing satu `it`:
- sebagian: `qtyPass 30, qtyRework 0` → `poolWaiting` sisa 42.
- melebihi: `qtyPass 73, qtyRework 0` → `['Jumlah melebihi yang menunggu diperiksa (72 pcs).']`.
- operator lain: `operatorId 'OP-002'` → `['Operator OP-002 bertugas di P02, bukan P03.']`.
- tanpa alasan: `reason ''` → `['Pilih alasan rework.']`.
- tujuan sesudah pembuat: `targetProc 'P03'` → `['Divisi penyebab/tujuan tidak berlaku untuk titik tolakan ini.']`.
- scrap: `qtyPass 70, qtyRework 0, qtyScrap 2` + alasan scrap → baris rs Scrap ber-`stage` `'Basecoat'` (divisi penyebab).
- ganda dalam 1 menit → pesan memuat `duplikat`.
- batal: `eng.cancel('check', id, 'salah')` → `checks` VOID, kartu VOID, 72 menunggu lagi.
- batal ditolak setelah `stage(eng, 'P03', { pick: 'DG1', qty: 50 })` → `ok` false, pesan memuat `sudah dipakai`.
- batal ditolak setelah kartunya dikerjakan → pesan memuat `Batalkan langkah rework`.

- [ ] **Step 2:** Jalankan, harapkan FAIL.
- [ ] **Step 3:** Implementasi. `causeProc` kosong → divisi pembuat; `targetProc` kosong → `causeProc`; keduanya harus anggota `poolCauses(stage)`. Jumlah bulat ≥ 0, total > 0. Kartu dan baris scrap ditulis lewat `buildRsRows` dalam dua panggilan (stage rework = nama pemeriksa, stage scrap = nama penyebab). Batal ditolak bila `poolStock` menjadi negatif.
- [ ] **Step 4:** `submitCheckTx` memakai `runEngineTx` dan menambah audit `POOL`; skema Zod `checkInputSchema` mengikuti `CheckInput`; action mengikuti pola `submitReworkStepAction`.
- [ ] **Step 5:** `npm test && npm run typecheck`. Commit `feat(serah-terima): periksa terima dan pembatalannya`.

---

### Task 4: Kartu stok bersama di antrean rework

**Files:**
- Modify: `src/domain/engine.ts` (`submitReworkStep`, `checkReworkStep`, `cancelReworkStep`), `src/features/mes/queries.ts` (`reworkQueue`)
- Test: `tests/serah-terima.test.ts`, `tests/rework-queue.test.ts`

**Interfaces:**
- Consumes: `isPoolCard`, `poolOutput`, `submitCheck`.
- Produces: `ReworkQueueItem` mendapat `inspection: boolean` (kartu stok bersama di divisi pemeriksanya) dan `pool: boolean`; `origin` kartu stok bersama = `Stok bersama · cat dasar White` (tanpa cat: `Stok bersama · Buffing`).

- [ ] **Step 1: Tes gagal** (`step` = `eng.submitReworkStep` untuk kartu pertama, semua jumlah bawaan 0):

```ts
it('Buffing → Basecoat → diperiksa lagi oleh Decal', () => {
  const eng = atDecal(); check(eng);
  expect(step(eng, 'P01', 'OP-001', { qtyOk: 22 }).errors).toEqual([]);
  expect(step(eng, 'P02', 'OP-002', { qtyOk: 22 }).errors).toEqual([]);
  expect(poolStock(eng.S).cat.White).toBe(50);
  expect(step(eng, 'P03', 'OP-003', { qtyOk: 22 }).errors).toEqual([]);
  expect(poolStock(eng.S).cat.White).toBe(72);
  expect(poolHeld(eng.S)).toBe(0);
  expect(eng.S.prod).toEqual([]);
  expect(eng.S.qc).toEqual([]);
});
```

Tambah:
- ditolak lagi di Decal (`qtyOk 20, qtyRework 2, targetProc 'P02', causeProc 'P02'`) → `cardLots` = `[{ proc: 'P02', round: 2, qty: 2 }]`, saldo White 70, `poolHeld` 2.
- rework di tengah jalur (P02 dengan `qtyRework`) ditolak.
- membatalkan langkah P03 setelah stoknya dipakai Decal ditolak; bila belum dipakai, saldo kembali 50.
- `reworkQueue(S, 'P03', now)` berisi kartu dengan `inspection: true` setelah langkah P02.

- [ ] **Step 2:** Jalankan, harapkan FAIL.
- [ ] **Step 3:** Untuk kartu stok bersama: lewati pemeriksaan PO, `ledger`, `exitCard`, dan `refresh`; `qtyRework` hanya boleh bila `d.proc === rejectPid(card.stage)`, tujuan dan penyebab harus `< d.proc`; scrap di titik periksa dicatat atas nama divisi `card.causeProc`; pembatalan ditolak bila `poolStock` menjadi negatif. Kartu PO tidak berubah.
- [ ] **Step 4:** `npm test && npm run typecheck`. Commit `feat(serah-terima): antrean rework untuk kartu stok bersama`.

---

### Task 5: Laporan dan target memakai yang lolos

**Files:**
- Modify: `src/domain/pool.ts`, `jadwal/realisasi.ts`, `laporan/{harian,monitoring,produksi,selisih,wip,dashboard}.ts`, `src/app/mes/{wip,stok-bersama,riwayat}/page.tsx`
- Test: `tests/serah-terima-laporan.test.ts`

**Interfaces:**
- Produces:
  - `poolRejects(S): { timestamp: Date; stage: PoolStage; rework: number; scrap: number }[]` — scrap baris stok bersama, pemeriksaan, dan langkah kartu stok bersama, dibebankan ke divisi penyebab
  - `poolWipReport(S: Snapshot)` (argumen berubah); `PoolLine` mendapat `held: number`; `total` = siap + `held`

- [ ] **Step 1: Tes gagal** dari skenario `atDecal(); check(eng)`:
  - `actualByDay` hari itu: `Basecoat` = 50, `Buffing` = 72.
  - setelah 22 lolos (Task 4) pada hari berikutnya (`tanggal`): hari kedua `Basecoat` = 22, `Buffing` = 0.
  - `poolRejects`: satu entri `{ stage: 'Basecoat', rework: 22, scrap: 0 }`.
  - `poolWipReport(S)`: baris Basecoat `ok` 50, `held` 22; `check` `'OK'`; `total` 72.
- [ ] **Step 2:** Jalankan, harapkan FAIL.
- [ ] **Step 3:** `ok` semua laporan stok bersama diambil dari `poolOutput` pada tanggalnya; `input` tetap dari baris stok bersama; rework/scrap dari `poolRejects`. WIP dashboard menambah `poolHeld`. Tabel stok bersama di halaman WIP mendapat kolom `Belum lolos`. Riwayat menampilkan baris `checks` (jenis `Periksa terima`).
- [ ] **Step 4:** `npm test && npm run typecheck`. Commit `feat(serah-terima): laporan dan target dari hasil lolos`.

---

### Task 6: Layar periksa di halaman divisi

**Files:**
- Create: `src/features/mes/check-form.tsx`
- Modify: `src/features/mes/stage-page.tsx`, `rework-queue.tsx`, `rework-cards.tsx`, `src/app/mes/rework/page.tsx`

**Interfaces:**
- Consumes: `poolWaiting`, `poolCauses`, `CHECKER`, `submitCheckAction`, `ReworkQueueItem.inspection`.
- Produces: `CheckForm({ lots, operators, reasons, recent })`.

- [ ] **Step 1:** `CheckForm` di **atas** form input pada `/mes/input/basecoat`, `decal`, `topcoat`: judul `Menunggu diperiksa · dari {pembuat}`; per kelompok: jumlah, umur tertua, `Lolos`, `Rework`, `Scrap`; bila rework > 0: `Kirim ke` (dari `poolCauses`), `Penyebab` (bawaan pembuat), alasan, penanganan; bila scrap > 0: alasan dan penanganan scrap. Tersembunyi bila tidak ada yang menunggu. Di bawahnya 10 pemeriksaan terakhir dengan `CancelButton kind="check"`.
- [ ] **Step 2:** `ReworkQueue`: item `inspection` berlabel `Periksa ulang`, kolom `Lolos` / `Rework lagi` / `Scrap`; item `pool` yang bukan `inspection` tidak punya `Rework lagi`. Pilihan tujuan untuk kartu stok bersama hanya divisi sebelum `proc`.
- [ ] **Step 3:** Tabel kartu menampilkan `Stok bersama` pada kolom PO bila `poId` kosong.
- [ ] **Step 4:** `npm run typecheck && npm test && npm run build`, harapkan lolos.
- [ ] **Step 5:** `npm run dev`, jalankan skenario 72 → 50/22 → Buffing → Basecoat → Decal lolos 22 di browser pada lebar 375 px; tiap form bisa diisi tanpa geser menyamping.
- [ ] **Step 6:** Commit `feat(serah-terima): layar periksa terima`.

---

### Task 7: Papan Posisi Batok

**Files:**
- Create: `src/domain/laporan/papan.ts`, `src/app/mes/papan-posisi/page.tsx`, `src/components/auto-refresh.tsx`, `tests/papan.test.ts`
- Modify: `src/features/mes/mes-nav.tsx` (menu `Papan Posisi`, di bawah `Monitoring Produksi`)

**Interfaces:**
- Produces:
  - `interface BoardRow { pid: string; name: string; waitingCheck: number | null; ready: number | null; rework: number; oldestAt: Date | null; scrapToday: number; cards: { id: string; origin: string; rejectStage: string; causeProc: string; handling: string; qty: number; since: Date }[] }`
  - `posisiBoard(S: Snapshot, today: string): BoardRow[]` — selalu 7 baris, `P01`..`P07`
  - `AutoRefresh({ seconds }: { seconds: number })` — `router.refresh()` berkala, berhenti saat tab tersembunyi

Sumber angka:

| Baris | waitingCheck | ready |
|---|---|---|
| Buffing | `null` | `null` |
| Basecoat / Decal / Topcoat | `poolWaiting` Buffing / Basecoat / Decal | saldo `buf` / `cat` / `decal` |
| QC 1 | unit sudah dicat yang belum diperiksa QC 1, semua PO | `null` |
| Assembly | `null` | unit lolos QC 1 yang belum dirakit |
| QC 2 | unit dirakit yang belum diperiksa QC 2 | `null` |

Lot kartu di titik periksa kartu stok bersama masuk `waitingCheck` divisi itu; lot kartu lain masuk `rework`.

- [ ] **Step 1: Tes gagal:**
  - `atDecal(); check(eng)`: Buffing `rework` 22 dengan satu kartu; Decal `ready` 50, `waitingCheck` 0; `oldestAt` Buffing = waktu kartu.
  - `atQc1()` (helper rework): QC 1 `waitingCheck` 10. Setelah QC 1 lolos 10: QC 1 0, Assembly `ready` 10.
  - `rejectQc1(eng)` (3 pcs, penyebab Topcoat): Topcoat `rework` 3, QC 1 `waitingCheck` 0.
  - scrap hari ini terhitung, scrap kemarin tidak.
- [ ] **Step 2:** `npx vitest run tests/papan.test.ts`, harapkan FAIL.
- [ ] **Step 3:** Implementasi `posisiBoard`. `oldestAt` = yang tertua di antara lot menunggu, lot siap stok bersama (FIFO), dan kartu; saldo per PO tidak punya umur.
- [ ] **Step 4:** Halaman mengikuti pola `Suspense` + `PageLoading`; tampilkan `diperbarui HH:mm:ss` (Asia/Jakarta); tabel di layar lebar, satu kotak per divisi di HP; baris bisa dibuka (`<details>`); baris dengan `waitingCheck + rework` terbesar diberi warna; `<AutoRefresh seconds={10} />`.
- [ ] **Step 5:** `npm test && npm run typecheck && npm run build`. Buka dua tab, simpan pemeriksaan di satu tab, angka di tab papan berubah ≤ 10 detik.
- [ ] **Step 6:** Commit `feat(papan): papan posisi batok per divisi`.

---

### Task 8: Uji coba dari HP

**Files:**
- Modify: `next.config.ts`, `.env.example` (bila ada; bila tidak, buat)

- [ ] **Step 1:** `allowedDevOrigins: process.env.DEV_ORIGINS?.split(",") ?? []` di `next.config.ts`; contoh `DEV_ORIGINS=192.168.100.77` di `.env.example`.
- [ ] **Step 2:** `DEV_ORIGINS=<IP laptop> npm run dev`; dari HP di Wi-Fi yang sama buka `http://<IP laptop>:3000`, masuk, dan jalankan skenario 72 pcs. Langkah ini dilakukan pengguna.
- [ ] **Step 3:** Commit `chore(dev): izinkan akses dev dari HP`.
