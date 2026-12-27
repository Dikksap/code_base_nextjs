# Halaman per Divisi Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tiap divisi punya halaman sendiri di `/divisi/...`, tanpa sidebar MES, untuk dipakai lewat HP.

**Architecture:** Rute statis `src/app/divisi/*` dengan layout sendiri. Isinya memakai komponen yang sama dengan `/mes` (`StagePage`; isi QC dipindah ke komponen bersama). Daftar divisi ada di satu file data.

**Tech Stack:** Next.js 16.5 (App Router, `cacheComponents: true`), React 19, Tailwind 4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-28-halaman-divisi-design.md`

## Global Constraints

- Alamat: `/divisi`, `/divisi/buffing`, `/divisi/basecoat`, `/divisi/decal`, `/divisi/topcoat`, `/divisi/assembly`, `/divisi/qc`.
- Wajib login, sama dengan `/mes`. Tanpa hak akses per divisi.
- Halaman `/mes` tidak berubah tampilan maupun aturannya. Komponen dipakai bersama, tidak disalin.
- Cache Components: komponen halaman tidak boleh `async`; data dimuat di dalam `<Suspense>`.
- Baca panduan terkait di `node_modules/next/dist/docs/` sebelum menulis kode (AGENTS.md).
- Branch `barcode` punya perubahan lain yang belum di-commit: `git add` hanya file milik tugas ini.

## Review Focus

- Membuka alamat divisi tanpa login harus ke `/login` (diuji di Task 2).
- Sesi habis (7 hari), PIC login lagi dan mendarat di `/beranda`: harus ada jalan satu ketuk ke `/divisi` (Task 2, langkah 4; diperiksa manual).
- Layar 375 px: halaman tidak boleh bergeser ke samping; tabel boleh digeser di dalam kotaknya (diperiksa manual di Task 2).
- Simpan dari halaman divisi harus memperbarui daftar di halaman itu juga (form sudah memakai `router.refresh()`; diperiksa manual).
- Tautan "Catat di Perpindahan" pada form QC tetap membawa ke `/mes/perpindahan`. Ini dibiarkan: QC perlu jalan itu untuk melanjutkan.

---

### Task 1: Isi QC menjadi komponen bersama

**Files:**
- Create: `src/features/mes/qc-page.tsx`
- Modify: `src/app/mes/qc/page.tsx`

**Interfaces:**
- Produces: `export function QcPageView(): JSX.Element` dari `@/features/mes/qc-page` (sudah berisi `<Suspense fallback={<PageLoading />}>`).

- [ ] **Step 1:** Pindahkan `QcContent` beserta impornya, tanpa mengubah isi, dari `src/app/mes/qc/page.tsx` ke `src/features/mes/qc-page.tsx`, dibungkus `QcPageView`. `page.tsx` tinggal `metadata` (tetap `"Input QC — MES"`) dan `return <QcPageView />`.
- [ ] **Step 2:** Jalankan `npm run typecheck && npm test`. Diharapkan: tanpa galat tipe, semua tes lulus.
- [ ] **Step 3:** Commit kedua file: `refactor(qc): isi halaman QC jadi komponen bersama`.

### Task 2: Rute `/divisi`

**Files:**
- Create: `src/features/divisi/divisions.ts`, `src/app/divisi/layout.tsx`, `src/app/divisi/page.tsx`, `src/app/divisi/{buffing,basecoat,decal,topcoat,assembly,qc}/page.tsx`
- Modify: `src/proxy.ts`, `src/app/beranda/page.tsx`
- Test: `tests/divisi.test.ts`

**Interfaces:**
- Consumes: `StagePage({ proc })` dari `@/features/mes/stage-page`; `QcPageView` dari Task 1.
- Produces: `export const DIVISIONS: { slug: string; label: string; proc: string | null }[]` — `buffing/Buffing/P01`, `basecoat/Basecoat/P02`, `decal/Decal/P03`, `topcoat/Topcoat/P04`, `assembly/Assembly/P06`, `qc/QC/null`.

- [ ] **Step 1: Tulis tes yang gagal** di `tests/divisi.test.ts`:

```ts
it("tiap divisi punya halaman dengan proses yang benar", () => {
  expect(DIVISIONS.map((d) => d.slug)).toEqual(["buffing", "basecoat", "decal", "topcoat", "assembly", "qc"]);
  for (const d of DIVISIONS) {
    const source = readFileSync(`src/app/divisi/${d.slug}/page.tsx`, "utf8");
    expect(source).toContain(d.proc ? `<StagePage proc="${d.proc}" />` : "<QcPageView />");
  }
});

it.each(["/divisi", "/divisi/basecoat"])("%s tanpa login diarahkan ke /login", (path) => {
  const res = proxy(new NextRequest(`http://localhost${path}`));
  expect(res.headers.get("location")).toBe("http://localhost/login");
});

it("matcher proxy mencakup /divisi", () => {
  expect(config.matcher).toContain("/divisi/:path*");
});
```

- [ ] **Step 2:** Jalankan `npx vitest run tests/divisi.test.ts`. Diharapkan: GAGAL (modul `divisions` belum ada).
- [ ] **Step 3:** Buat `divisions.ts` dan halaman-halaman divisi.
  - `layout.tsx`: cek sesi seperti `MesShell` di `src/app/mes/layout.tsx` (`getCurrentUser()` di dalam `<Suspense>`, `redirect("/login")`). Kepala lengket `app-bar` berisi tautan `← Divisi` ke `/divisi`, `ThemeToggle`, dan tombol Keluar (`logout`). Satu kolom, `min-w-0`.
  - `/divisi/page.tsx`: judul "Pilih Divisi"; kartu tautan besar dari `DIVISIONS`, dua kolom di HP.
  - Tiap halaman divisi mengikuti pola `src/app/mes/input/buffing/page.tsx`; `metadata.title` = `"<label> — Divisi"`.
  - `proxy.ts`: tambahkan `/divisi` pada kondisi dan matcher.
- [ ] **Step 4:** Di `src/app/beranda/page.tsx`, tambahkan kartu "Halaman Divisi" (untuk semua pengguna) bertautan ke `/divisi`, pola sama dengan kartu MES Produksi.
- [ ] **Step 5:** Jalankan `npm test && npm run typecheck && npm run lint && npm run build`. Diharapkan: semua lulus.
- [ ] **Step 6:** Jalankan server dev, buka pada lebar 375 px: `/divisi`, `/divisi/basecoat`, `/divisi/qc`. Periksa tidak ada geser samping halaman, satu simpan periksa/input memperbarui daftar, dan kartu di `/beranda` sampai ke `/divisi`.
- [ ] **Step 7:** Commit file tugas ini: `feat(divisi): halaman per divisi di luar /mes`.
