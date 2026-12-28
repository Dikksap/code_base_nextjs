import { describe, expect, it } from "vitest";
import type { MesEngine } from "@/domain/engine";
import { actualByDay } from "@/domain/jadwal/realisasi";
import { autoDaily } from "@/domain/laporan/harian";
import { poolWipReport } from "@/domain/laporan/wip";
import { poolRejects } from "@/domain/pool";
import { newEngine, passAll, stage } from "./helpers/pool";

/** 72 lolos Buffing dan selesai Basecoat; Decal meloloskan 50, mengembalikan 22 ke Buffing (hari yang sama). */
function rejected() {
  const eng = newEngine();
  stage(eng, "P01", { qty: 72 });
  passAll(eng);
  stage(eng, "P02", { pick: "White", qty: 72 });
  expect(eng.submitCheck({ stage: "Basecoat", key: "White", operatorId: "OP-003", qtyPass: 50, qtyRework: 22, qtyScrap: 0, targetProc: "P01", reason: "Cat tidak rata", handling: "Amplas ulang" }).errors).toEqual([]);
  return eng;
}
function finishCard(eng: MesEngine, tanggal: string) {
  const cardId = eng.S.rs.find((r) => r.kind === "Rework")!.id;
  for (const proc of ["P01", "P02", "P03"]) {
    expect(eng.submitReworkStep({ cardId, proc, round: 1, operatorId: `OP-00${proc.slice(2)}`, qtyOk: 22, qtyRework: 0, qtyScrap: 0, qtySendBack: 0, tanggal }).errors).toEqual([]);
  }
}
const day = (eng: MesEngine, d: string) => actualByDay(eng.S).get(d)!;

describe("laporan memakai hasil lolos", () => {
  it("Basecoat tercatat 50, sisanya saat lolos", () => {
    const eng = rejected();
    expect([day(eng, "2026-12-01").Buffing, day(eng, "2026-12-01").Basecoat]).toEqual([72, 50]);
    finishCard(eng, "2026-12-02");
    expect([day(eng, "2026-12-02").Buffing, day(eng, "2026-12-02").Basecoat]).toEqual([0, 22]);
  });

  it("data harian memakai input yang dikerjakan dan OK yang lolos", () => {
    const rows = autoDaily(rejected().S, new Set(), new Set());
    expect(rows.find((r) => r.division === "BASECOAT")).toMatchObject({ processed: 72, ok: 50 });
  });

  it("tolakan dibebankan ke divisi penyebab", () => {
    expect(poolRejects(rejected().S).map(({ stage, rework, scrap }) => ({ stage, rework, scrap }))).toEqual([{ stage: "Basecoat", rework: 22, scrap: 0 }]);
  });

  it("WIP stok bersama memisahkan yang belum lolos", () => {
    const report = poolWipReport(rejected().S);
    expect(report.stages[1]).toMatchObject({ label: "Basecoat", ok: 50, held: 22 });
    expect([report.check, report.total]).toEqual(["OK", 72]);
  });
});
