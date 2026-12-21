# Rework Tahap 1: Kartu dan Antrean Rework — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Helm rework menjadi kartu yang dikerjakan lewat antrean tiap divisi sampai lolos di titik yang menolaknya (warna tetap).

**Architecture:** Kartu = baris `ReworkScrapLog` jenis Rework yang punya `causeProc`. Pekerjaannya dicatat di tabel baru `rework_step`; posisi dihitung dari langkah, tidak disimpan. Saat lolos di titik tolakan, engine membuat baris QC/produksi "keluar rework" sehingga helm masuk lagi ke alur biasa. Baris rework lama (tanpa `causeProc`) tetap lewat perpindahan P10.

**Tech Stack:** Next.js 16 (App Router, Server Actions), Prisma 7 + PostgreSQL, Zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-21-penanganan-rework-design.md`

## Global Constraints

- Baca panduan terkait di `node_modules/next/dist/docs/` sebelum menulis kode halaman atau action (AGENTS.md).
- Teks layar dan pesan galat berbahasa Indonesia.
- Transaksi tidak dihapus; pembatalan menandai `VOID`.
- Aturan bisnis ada di `src/domain/` (murni, tanpa database).
- Tes paritas (`tests/parity.test.ts`, `tests/stage.test.ts`) tetap lolos tanpa mengubah fixture. Karena itu domain menerima rework tanpa `causeProc` (alur lama); **server action** yang mewajibkannya.
- Tidak termasuk tahap ini: ganti warna/decal/PO, stok lebih, tampilan WIP rework dan pemisahan angka laporan.
- Setiap tugas selesai bila `npm test` dan `npm run typecheck` lolos.

## Review Focus

1. Kartu keluar sebagian: PO belum `Completed` selama masih ada sisa di kartu (Tugas 4).
2. Simpan ganda langkah rework: ditolak sebagai duplikat (Tugas 4).
3. Tanggal mundur sebelum helm ditolak: ditolak, umur tidak boleh negatif (Tugas 4).
4. Seluruh kartu di-scrap: kebutuhan pengganti PO muncul lagi (Tugas 2).
5. Kartu tolakan QC 2 gagal lagi di QC 1: tetap harus lolos QC 2 (Tugas 4).

---

### Tugas 1: Model kartu rework

**Files:**
- Create: `src/domain/rework.ts`, `tests/rework.test.ts`
- Modify: `src/domain/types.ts`, semua literal `Snapshot` yang dilaporkan typecheck (tambah `rws: []`)

**Produces:**
```ts
// types.ts
ReasonLine  += { causeProc?: string; targetProc?: string }
ReasonInput += { reworkCause?: string; reworkTarget?: string }
RsRow       += { causeProc?: string; targetProc?: string }
ProdRow, QcRow += { cardStepId?: string }   // terisi = baris keluar rework
export interface ReworkStepRow { id; timestamp: Date; status: Status; cardId: string; proc: string; round: number;
  operatorId: string; productId: string; qtyOk: number; qtyRework: number; qtyScrap: number; qtySendBack: number;
  targetProc: string; causeProc: string; reason: string; handling: string; note: string }
Snapshot += { rws: ReworkStepRow[] }
// rework.ts
rejectPid(stage: string): string      // 'QC 1'→P05, 'QC 2'→P07, 'Topcoat'→P04, 'Assembly'→P06, lainnya ''
workProcs(pid: string): string[]      // dari ['P01','P02','P03','P04','P06'] yang <= pid
isCard(r: RsRow): boolean             // kind 'Rework' && !!causeProc
cardLots(S, card: RsRow): { cardId: string; proc: string; round: number; qty: number }[]   // hanya qty > 0
cardTotals(S, card: RsRow): { open: number; exited: number; scrapped: number; productId: string }
```

Aturan lipatan: awal = lot (`targetProc`, putaran 1, `qty`). Tiap langkah AKTIF mengurangi lot (`proc`, `round`) sebesar ok+rework+scrap+sendBack. `ok`: bila `proc` = titik tolakan → `exited`, selain itu pindah ke tahap berikutnya pada urutan P01..P07. `rework` → (`targetProc`, round+1). `sendBack` → (`targetProc`, round). `productId` = dari langkah P06 terakhir, bila tidak ada milik kartu.

- [ ] **Step 1: Tulis tes gagal** — `card` = RsRow QC 2, `qty` 5, `causeProc`/`targetProc` 'P02'; helper `step(proc, round, over)` di berkas tes.

```ts
expect(workProcs("P05")).toEqual(["P01","P02","P03","P04"]);
expect(workProcs("P07")).toEqual(["P01","P02","P03","P04","P06"]);
expect(cardLots(S, card)).toEqual([{ cardId: card.id, proc: "P02", round: 1, qty: 5 }]);
S.rws = [step("P02", 1, { qtyOk: 3, qtyScrap: 1 })];
expect(cardLots(S, card).map((l) => [l.proc, l.qty])).toEqual([["P02", 1], ["P03", 3]]);
expect(cardTotals(S, card)).toMatchObject({ open: 4, exited: 0, scrapped: 1 });
// lewati sampai P07: langkah ok di P07 menambah exited; rework di P05 → (targetProc, putaran 2)
```
- [ ] **Step 2:** `npx vitest run tests/rework.test.ts` → FAIL (modul belum ada).
- [ ] **Step 3:** Tulis tipe dan `rework.ts`.
- [ ] **Step 4:** `npm test && npm run typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(rework): model kartu rework`.

### Tugas 2: Saldo memperhitungkan kartu

**Files:** Modify `src/domain/ledger.ts`, `src/domain/pool.ts` (`scrapOf`), `src/domain/rs.ts`; Test `tests/rework-ledger.test.ts`

**Consumes:** Tugas 1. **Produces:** `ledger()` yang memuat kartu; `rsDone` untuk kartu = `exited + scrapped`.

Per kartu AKTIF milik PO: `bal[titik] -= card.qty - exited`; `bal.P10 += open`; scrap kartu masuk `scrap` dan `scrapBy[proc langkah]` **tanpa** mengurangi `bal` divisi itu. Baris ber-`cardStepId` dikecualikan dari: total input produksi, total dan sisa `qtyCheck` QC, dan pemeriksaan referensi QC. `pass2` tetap memuatnya. `autoFromReturn` mengabaikan kartu.

- [ ] **Step 1: Tes gagal** — snapshot tulis tangan: PO target 10; P01..P04 ok 10 beserta perpindahannya sampai P05; QC 1 check 10, pass 7, rework 3; kartu 3 (`P02`).

```ts
let L = ledger(S, po);
expect([L.errors, L.bal.P05, L.bal.P10, L.diff]).toEqual([[], 7, 3, 0]);
// langkah scrap 3 di P02
L = ledger(S, po);
expect([L.bal.P05, L.bal.P10, L.bal.P02, L.scrap, L.scrapBy.P02, L.diff]).toEqual([7, 0, 0, 3, 3, 0]);
expect(poRemain(S, S.pos[0]!)).toBe(3);
expect(rsStatus(S, S.rs[0]!).status).toBe("Selesai");
```
- [ ] **Step 2:** `npx vitest run tests/rework-ledger.test.ts` → FAIL.
- [ ] **Step 3:** Implementasi.
- [ ] **Step 4:** `npm test && npm run typecheck` → PASS (termasuk paritas).
- [ ] **Step 5:** Commit `feat(rework): saldo per PO memuat kartu`.

### Tugas 3: Tolakan membuat kartu

**Files:** Modify `src/domain/{rs,engine,validate,stage}.ts`, `src/features/mes/queries.ts` (`movementCandidates`); Create `tests/helpers/rework.ts`, `tests/rework-create.test.ts`

**Produces:** `tests/helpers/rework.ts` mengekspor `atQc1(): MesEngine` (PO target 10, operator `OP-00n` untuk P0n, jam maju 11 menit per panggilan, P01..P04 ok 10 lalu dipindah ke P05).

Perilaku:
- `buildRsRows` menyalin `causeProc`/`targetProc` (target kosong = penyebab); `runStage` meneruskan `reworkCause`/`reworkTarget`.
- `submitQC`/`submitProduction` menolak: penyebab/tujuan di luar `workProcs(rejectPid)` → `Divisi penyebab/tujuan tidak berlaku untuk titik tolakan ini.`; penyebab pada tahap tanpa `rejectPid` → `Rework hanya dicatat dari Topcoat, Assembly, QC 1, atau QC 2.`
- Tidak ada kandidat perpindahan REWORK untuk sumber berkartu; `validateMovement` menolaknya: `Rework ini sudah punya kartu; kerjakan lewat antrean rework.`
- Membatalkan sumber yang belum dikerjakan ikut mem-VOID kartunya (juga di dalam `ledgerDelta`).
- Sumber yang kartunya sudah punya langkah: `Rework dari {id} sudah dikerjakan. Batalkan langkah rework-nya dulu.`

- [ ] **Step 1: Tes gagal**

```ts
const r = eng.submitQC({ ...qc1, qtyCheck: 10, qtyPass: 7, qtyRework: 3, qtyScrap: 0,
  reworkLines: [{ reason: "Cat tidak rata", handling: "Cat ulang", qty: 3, causeProc: "P02" }] });
expect(r.ok).toBe(true);
expect(eng.S.rs.at(-1)).toMatchObject({ kind: "Rework", causeProc: "P02", targetProc: "P02", qty: 3 });
expect(movementCandidates(eng.S, po).filter((c) => c.type === "REWORK")).toEqual([]);
expect(ledger(eng.S, po).bal.P10).toBe(3);
expect(eng.cancel("qc", r.id!, "salah").ok).toBe(true);
expect(ledger(eng.S, po).bal.P10).toBe(0);
// causeProc "P06" pada QC 1 → ok false, pesan di atas
// sumber dengan satu langkah di eng.S.rws → cancel ok false
```
- [ ] **Step 2:** `npx vitest run tests/rework-create.test.ts` → FAIL.
- [ ] **Step 3:** Implementasi.
- [ ] **Step 4:** `npm test && npm run typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(rework): tolakan membuat kartu`.

### Tugas 4: Mengerjakan kartu

**Files:** Modify `src/domain/engine.ts`, `src/domain/config.ts` (`ID_PREFIX.rws: 'RWS'`); Test `tests/rework-step.test.ts`

**Produces:**
```ts
export interface ReworkStepInput { cardId: string; proc: string; round: number; operatorId: string;
  qtyOk: number; qtyRework: number; qtyScrap: number; qtySendBack: number; targetProc?: string; causeProc?: string;
  reason?: string; handling?: string; scrapReason?: string; scrapHandling?: string; size?: string; note?: string; tanggal?: string }
MesEngine.submitReworkStep(d: ReworkStepInput): Result   // id 'RWS-000001'
```

Validasi (pesan):
- Jumlah total > 0 dan ≤ lot (`proc`,`round`): `Jumlah melebihi sisa kartu di tahap ini ({n} pcs).`
- Operator aktif milik `proc`; PO masih terbuka (aturan yang sama dengan `validate.ts`).
- `qtyRework` hanya di P04..P07, wajib `causeProc`, `targetProc` (dalam `workProcs(proc)`), `reason`, `handling`.
- `qtySendBack` wajib `targetProc` dalam `workProcs(proc)` dan sebelum `proc`.
- `qtyScrap` wajib alasan dan penanganan scrap → baris `rs` jenis Scrap dengan `refId` = id langkah.
- P06 dengan `qtyOk` > 0 wajib `size` yang ada di Master Produk untuk warna itu; hasilnya `step.productId`.
- Tanggal sebelum `card.timestamp` (hari Jakarta): `Tanggal sebelum helm ditolak.`
- Sama persis dalam 10 menit: `Transaksi duplikat…` (format pesan yang ada).

Saat `proc` = titik tolakan dan `qtyOk` > 0, buat baris keluar ber-`cardStepId`:

| Titik | Baris |
|---|---|
| P05 / P07 | `QcRow` stage QC 1 / QC 2, `refId` = id langkah, check = pass = qtyOk; QC 2 juga membuat FG (ukuran dari `cardTotals().productId`; `createFg` menerima `productId`) |
| P04 | `ProdRow` P04, input = ok = qtyOk |
| P06 | `ProdRow` P06 + perpindahan NORMAL P06→P07 |

Terakhir `refresh(poId)`.

- [ ] **Step 1: Tes gagal** — dari `atQc1()` + tolakan 3 (penyebab P04):

```ts
const run = (proc, over = {}) => eng.submitReworkStep({ cardId, proc, round: 1, operatorId: `OP-00${proc[2]}`,
  qtyOk: 0, qtyRework: 0, qtyScrap: 0, qtySendBack: 0, ...over });
expect(run("P04", { qtyOk: 3 }).ok).toBe(true);
expect(run("P05", { qtyOk: 2 }).ok).toBe(true);
expect(eng.S.qc.at(-1)).toMatchObject({ stage: "QC 1", qtyPass: 2, cardStepId: expect.any(String) });
expect(ledger(eng.S, po)).toMatchObject({ errors: [], diff: 0 });
expect(ledger(eng.S, po).bal.P10).toBe(1);
expect(eng.S.pos[0]!.status).not.toBe("Completed");
```
Tes lain di berkas yang sama: melebihi lot; simpan dua kali persis (ok false, "duplikat"); tanggal sehari sebelum tolakan; kartu QC 2 yang di-rework di QC 1 pindah ke putaran 2 dan baru `exited` setelah lolos P07, menghasilkan satu FG berukuran dari langkah P06.
- [ ] **Step 2:** `npx vitest run tests/rework-step.test.ts` → FAIL.
- [ ] **Step 3:** Implementasi.
- [ ] **Step 4:** `npm test && npm run typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(rework): input langkah rework`.

### Tugas 5: Membatalkan langkah

**Files:** Modify `src/domain/engine.ts` (`cancel`); Test `tests/rework-step.test.ts`

**Produces:** `cancel(kind, ...)` menerima `'rwstep'`.

- Hanya langkah AKTIF terakhir pada kartu: `Batalkan dulu langkah rework yang lebih baru ({id}).`
- Ikut VOID: baris keluar, FG, perpindahan otomatis, dan baris scrap milik langkah itu; ditolak bila ledger menjadi salah atau FG sudah dikirim (pesan yang ada).
- Membatalkan baris keluar langsung (`prod`/`qc`/`mov` miliknya): `Batalkan lewat langkah rework {stepId}.`

- [ ] **Step 1: Tes gagal** — urutan P04 lalu P05: batal langkah P04 → ok false; batal langkah P05 → ok true, `qc` keluar berstatus VOID, `bal.P10` kembali 3; `cancel("qc", exitQcId)` → ok false.
- [ ] **Step 2:** `npx vitest run tests/rework-step.test.ts` → FAIL.
- [ ] **Step 3:** Implementasi.
- [ ] **Step 4:** `npm test && npm run typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(rework): batalkan langkah rework`.

### Tugas 6: Penyimpanan dan server action

**Files:** Modify `prisma/schema.prisma`, `src/features/mes/{snapshot,reset,transactions,actions,schema}.ts`; Create migrasi; Test `tests/rework-schema.test.ts`

**Produces:** `submitReworkStepAction(input: unknown): Promise<MesActionResult>`, `reworkStepInputSchema`.

- Skema: `ReworkScrapLog.causeProc`, `targetProc`; `ProductionEntry.cardStepId`, `QcEntry.cardStepId` (semua `String @default("")`); model `ReworkStep` → `@@map("rework_step")`, `cardId` berelasi ke `ReworkScrapLog`, `@@index([cardId])`.
- `persistDelta` menulis `rws` sesudah `rs`, termasuk perubahan status. `RESET_TABLES`: `reworkStep` sebelum `reworkScrapLog`.
- `CancelKind` dan `cancelInputSchema` menambah `'rwstep'`.
- Zod: baris rework wajib `causeProc` (`Divisi penyebab wajib dipilih/diisi.`), baris scrap tidak; input tahap dan produksi dengan rework > 0 wajib `reworkCause`.

- [ ] **Step 1: Tes gagal**

```ts
const base = { stage: "QC 1", operatorId: "OP-005", items: [{ poId: "P", batchId: "B", productId: "X", refId: "R",
  qtyCheck: 2, scrapLines: [], reworkLines: [{ reason: "a", handling: "b", qty: 1 }] }] };
expect(qcInputSchema.safeParse(base).success).toBe(false);
expect(stageInputSchema.safeParse({ proc: "P04", operatorId: "OP-004", qty: 2, rework: 1, scrap: 0 }).success).toBe(false);
expect(cancelInputSchema.safeParse({ kind: "rwstep", recordId: "RWS-000001", reason: "x" }).success).toBe(true);
```
- [ ] **Step 2:** `npx vitest run tests/rework-schema.test.ts` → FAIL.
- [ ] **Step 3:** Implementasi, lalu `npm run db:up && npx prisma migrate dev --name rework_card`. Migrasi hanya menambah kolom/tabel; bila Prisma meminta reset database, **berhenti dan tanyakan**.
- [ ] **Step 4:** `npm test && npm run typecheck && npx prisma validate` → PASS.
- [ ] **Step 5:** Commit `feat(rework): simpan kartu dan langkah rework`.

### Tugas 7: Penyebab dan tujuan di form

**Files:** Modify `src/features/mes/{qc-form,stage-form,produksi-form}.tsx` dan halaman pemanggilnya

Dua pilihan "Divisi penyebab" dan "Tujuan rework" pada tiap baris rework (QC) atau blok rework (tahap, produksi). Isinya `workProcs(titik)` dengan nama proses. Tujuan mengikuti penyebab sampai diubah sendiri.

- [ ] **Step 1:** Tambahkan kedua pilihan dan kirim `causeProc`/`targetProc` atau `reworkCause`/`reworkTarget`.
- [ ] **Step 2:** `npm run typecheck && npm run lint && npm run build` → tanpa galat.
- [ ] **Step 3:** Di `npm run dev`: QC 1 dengan rework tanpa penyebab ditolak; dengan penyebab tersimpan dan muncul di log Rework & Scrap.
- [ ] **Step 4:** Commit `feat(rework): pilih penyebab dan tujuan`.

### Tugas 8: Antrean rework dan data simulasi

**Files:**
- Create: `src/features/mes/rework-queue.tsx`, `tests/rework-queue.test.ts`
- Modify: `src/features/mes/{queries.ts,stage-page.tsx}`, `src/app/mes/{qc,rework}/page.tsx`, `prisma/seed-simulasi.ts`

**Produces:**
```ts
// queries.ts — urut firstAt terlama dulu
reworkQueue(S, proc: string, now: Date): { cardId: string; round: number; qty: number; poId: string; productId: string;
  origin: string; rejectStage: string; causeProc: string; firstAt: Date; ageDays: number }[]
```

- `ReworkQueue` tampil terpisah di bawah input biasa pada halaman Buffing, Basecoat, Decal, Topcoat, Assembly, dan di halaman QC (P05, P07). Kolom: Kartu, Asal, Ditolak di, Pcs, Umur, Putaran.
- Isian per baris: Selesai/Lolos, Scrap, Kirim mundur (+ tujuan); di P04..P07 juga Rework lagi (+ penyebab, tujuan, alasan, penanganan); ukuran hanya di P06. Satu tombol Simpan per baris.
- Halaman Rework & Scrap: daftar kartu terbuka dengan posisi dari `cardLots`; deskripsi halaman ini dan halaman QC diperbarui.
- `seed-simulasi`: beri `causeProc` pada baris rework, dan tiap hari proses antrean kartu (hilir dulu) lewat `submitReworkStep` sebelum pekerjaan biasa.

- [ ] **Step 1: Tes gagal** — dua kartu di P04 dengan tanggal beda:

```ts
const q = reworkQueue(eng.S, "P04", now);
expect(q.map((x) => x.cardId)).toEqual([older, newer]);
expect(q[0]).toMatchObject({ qty: 3, rejectStage: "QC 1", ageDays: 2, round: 1 });
expect(reworkQueue(eng.S, "P05", now)).toEqual([]);
```
- [ ] **Step 2:** `npx vitest run tests/rework-queue.test.ts` → FAIL.
- [ ] **Step 3:** Implementasi.
- [ ] **Step 4:** `npm test && npm run typecheck && npm run lint && npm run build` → PASS; `npm run db:seed-simulasi` (dry-run) selesai tanpa galat.
- [ ] **Step 5:** Di `npm run dev`: tolak 3 helm di QC 1 (penyebab Basecoat), kerjakan sampai lolos QC 1, pastikan muncul di Input Assembly.
- [ ] **Step 6:** Commit `feat(rework): antrean rework per divisi`.

## Saat dipasang

Rework lama yang masih terbuka tetap bisa diselesaikan lewat menu Perpindahan; hanya tolakan baru yang menjadi kartu.
