import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { hasilDivisi, hasilPerHari, type HasilRow } from "@/domain/laporan/divisi";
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

  it("tiap divisi punya tiga tab", () => {
    expect(divisionTabs("decal")).toEqual([
      { href: "/divisi/decal", label: "Beranda" },
      { href: "/divisi/decal/input", label: "Input Produksi" },
      { href: "/divisi/decal/hasil", label: "Hasil Produksi" },
    ]);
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

  it("mengelompokkan per tanggal Jakarta, tujuh hari terakhir", () => {
    const row = (id: string, at: string, ok: number): HasilRow => ({ id, at: new Date(at), what: "x", operatorId: "OP-001", ok, rework: 1, scrap: 0 });
    const days = hasilPerHari(
      [row("c", "2026-12-07T18:00:00Z", 5), row("b", "2026-12-07T01:00:00Z", 3), row("a", "2026-12-01T01:00:00Z", 9)],
      "2026-12-08",
    );
    // 18:00Z = 01:00 WIB hari berikutnya; 1 Desember di luar tujuh hari.
    expect(days.map((d) => [d.day, d.ok, d.rework, d.rows.length])).toEqual([["2026-12-08", 5, 1, 1], ["2026-12-07", 3, 1, 1]]);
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
