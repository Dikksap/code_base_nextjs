import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { hasilDivisi, rekapHasil, type HasilRow } from "@/domain/laporan/divisi";
import { DIVISIONS, divisionTabs, findDivision } from "@/features/divisi/divisions";
import { config, proxy } from "@/proxy";
import { newEngine, passAll, stage } from "./helpers/pool";

describe("daftar divisi", () => {
  it("tiap divisi punya alamat dan proses", () => {
    expect(DIVISIONS.map((d) => [d.slug, d.pids])).toEqual([
      ["buffing", ["P01"]], ["basecoat", ["P02"]], ["decal", ["P03"]],
      ["topcoat", ["P04"]], ["assembly", ["P06"]], ["qc", ["P05", "P07"]],
    ]);
    expect(findDivision("gudang")).toBeUndefined();
  });

  it.each([
    ["buffing", ["", "input", "rework", "hasil"]],
    ["basecoat", ["", "periksa", "input", "rework", "hasil"]],
    ["decal", ["", "periksa", "input", "rework", "hasil"]],
    ["topcoat", ["", "periksa", "input", "rework", "hasil"]],
    ["assembly", ["", "input", "rework", "hasil"]],
    ["qc", ["", "periksa", "rework", "hasil"]],
  ])("tab %s sesuai pekerjaannya", (slug, parts) => {
    expect(divisionTabs(slug).map((t) => t.href)).toEqual(parts.map((p) => `/divisi/${slug}${p && `/${p}`}`));
  });
});

describe("hasil produksi divisi", () => {
  it("hanya memuat catatan divisi itu, terbaru dulu", () => {
    const eng = newEngine();
    expect(stage(eng, "P01", { qty: 50 }).errors).toEqual([]);
    passAll(eng);
    expect(stage(eng, "P02", { pick: "White", qty: 30, scrap: 2, scrapReason: "Retak", scrapHandling: "Buang" }).errors).toEqual([]);

    expect(hasilDivisi(eng.S, ["P01"]).map((r) => [r.ok, r.rework, r.scrap])).toEqual([[50, 0, 0]]);
    expect(hasilDivisi(eng.S, ["P02"]).map((r) => [r.what, r.ok, r.scrap])).toEqual([["Cat dasar White", 28, 2]]);
    expect(hasilDivisi(eng.S, ["P04"])).toEqual([]);
  });

  it("melewati catatan yang dibatalkan", () => {
    const eng = newEngine();
    stage(eng, "P01", { qty: 50 });
    eng.S.pool[0]!.status = "VOID";
    expect(hasilDivisi(eng.S, ["P01"])).toEqual([]);
  });

  it("menjumlahkan semua catatan, tanpa batas tanggal, per jenis pekerjaan", () => {
    const row = (id: string, what: string, ok: number, at: string): HasilRow => ({ id, at: new Date(at), what, operatorId: "OP-001", ok, rework: 1, scrap: 2 });
    const rekap = rekapHasil([
      row("c", "Cat dasar White", 5, "2026-12-07T01:00:00Z"),
      row("b", "Cat dasar Black", 20, "2026-06-01T01:00:00Z"),
      row("a", "Cat dasar White", 9, "2025-01-01T01:00:00Z"),
    ]);
    expect([rekap.ok, rekap.rework, rekap.scrap]).toEqual([34, 3, 6]);
    expect(rekap.items).toEqual([
      { what: "Cat dasar Black", ok: 20, rework: 1, scrap: 2 },
      { what: "Cat dasar White", ok: 14, rework: 2, scrap: 4 },
    ]);
  });
});

describe("akses", () => {
  it.each(["/divisi", "/divisi/basecoat/input"])("%s tanpa login diarahkan ke /login", (path) => {
    const res = proxy(new NextRequest(`http://localhost${path}`));
    expect(res.headers.get("location")).toBe("http://localhost/login");
  });

  it("matcher proxy mencakup /divisi", () => {
    expect(config.matcher).toContain("/divisi/:path*");
  });
});

describe("isi halaman divisi", () => {
  // Cache Components: isi membaca jam (mis. loadPlanning), jadi tidak boleh ikut diprerender.
  it("ditunda ke waktu permintaan sebelum dirender", () => {
    const source = readFileSync("src/features/divisi/route.tsx", "utf8");
    const wait = source.indexOf("await io()");
    expect(wait).toBeGreaterThan(-1);
    expect(wait).toBeLessThan(source.indexOf("return render("));
  });
});
