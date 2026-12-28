import { describe, expect, it } from "vitest";
import { posisiBoard } from "@/domain/laporan/papan";
import type { Snapshot } from "@/domain/types";
import { newEngine, passAll, stage } from "./helpers/pool";
import { atQc1, base, op, rejectQc1 } from "./helpers/rework";

const row = (S: Snapshot, pid: string, today = "2026-12-01") => posisiBoard(S, today).find((r) => r.pid === pid)!;

function rejected() {
  const eng = newEngine();
  stage(eng, "P01", { qty: 72 });
  passAll(eng);
  stage(eng, "P02", { pick: "White", qty: 72 });
  eng.submitCheck({ stage: "Basecoat", key: "White", operatorId: "OP-003", qtyPass: 50, qtyRework: 22, qtyScrap: 0, targetProc: "P01", reason: "Cat tidak rata", handling: "Amplas ulang" });
  return eng;
}

describe("papan posisi", () => {
  it("selalu tujuh baris berurutan", () => {
    expect(posisiBoard(atQc1().S, "2026-12-01").map((r) => r.pid)).toEqual(["P01", "P02", "P03", "P04", "P05", "P06", "P07"]);
  });

  it("menunjukkan rework di tujuan dan yang lolos di pemeriksa", () => {
    const eng = rejected();
    expect(row(eng.S, "P01")).toMatchObject({ waitingCheck: null, ready: null, rework: 22 });
    expect(row(eng.S, "P01").cards).toMatchObject([{ rejectStage: "Decal", causeProc: "Basecoat", handling: "Amplas ulang", qty: 22 }]);
    expect(row(eng.S, "P01").oldestAt).toEqual(eng.S.rs[0]!.timestamp);
    expect(row(eng.S, "P03")).toMatchObject({ waitingCheck: 0, ready: 50 });
  });

  it("kartu yang menunggu diperiksa ulang masuk menunggu diperiksa", () => {
    const eng = rejected();
    const cardId = eng.S.rs[0]!.id;
    for (const proc of ["P01", "P02"]) eng.submitReworkStep({ cardId, proc, round: 1, operatorId: `OP-00${proc.slice(2)}`, qtyOk: 22, qtyRework: 0, qtyScrap: 0, qtySendBack: 0 });
    expect(row(eng.S, "P03")).toMatchObject({ waitingCheck: 22, ready: 50, rework: 0 });
  });

  it("menghitung tahap PO: menunggu QC 1 lalu siap di Assembly", () => {
    const eng = atQc1();
    expect(row(eng.S, "P05").waitingCheck).toBe(10);
    const source = eng.S.prod.at(-1)!;
    eng.submitQC({ ...base, stage: "QC 1", refId: source.id, operatorId: op("P05"), qtyCheck: 10, qtyPass: 10, qtyRework: 0, qtyScrap: 0 });
    expect([row(eng.S, "P05").waitingCheck, row(eng.S, "P06").ready]).toEqual([0, 10]);
  });

  it("tolakan QC 1 muncul sebagai rework di divisi tujuan", () => {
    const eng = atQc1();
    expect(rejectQc1(eng).errors).toEqual([]);
    expect([row(eng.S, "P04").rework, row(eng.S, "P05").waitingCheck, row(eng.S, "P06").ready]).toEqual([3, 0, 7]);
  });

  it("scrap hari ini saja", () => {
    const eng = newEngine();
    stage(eng, "P01", { qty: 10, scrap: 0 });
    passAll(eng);
    stage(eng, "P02", { pick: "White", qty: 10, scrap: 2, scrapReason: "Retak / pecah", scrapHandling: "Dibuang ke limbah" });
    expect(row(eng.S, "P02").scrapToday).toBe(2);
    expect(row(eng.S, "P02", "2026-12-02").scrapToday).toBe(0);
  });
});

describe("umur di tahap PO", () => {
  const mins = (d: Date | null) => d?.toISOString();

  it("QC 1 memakai hasil Topcoat tertua yang belum diperiksa, Assembly hasil lolos QC 1", () => {
    const eng = atQc1();
    const source = eng.S.prod.at(-1)!;
    expect(mins(row(eng.S, "P05").oldestAt)).toBe(mins(source.timestamp));
    eng.submitQC({ ...base, stage: "QC 1", refId: source.id, operatorId: op("P05"), qtyCheck: 10, qtyPass: 10, qtyRework: 0, qtyScrap: 0 });
    const passed = eng.S.qc.at(-1)!;
    expect(row(eng.S, "P05").oldestAt).toBeNull();
    expect(mins(row(eng.S, "P06").oldestAt)).toBe(mins(passed.timestamp));
  });

  it("QC 2 memakai hasil Assembly tertua yang belum diperiksa", () => {
    const eng = atQc1();
    eng.submitQC({ ...base, stage: "QC 1", refId: eng.S.prod.at(-1)!.id, operatorId: op("P05"), qtyCheck: 10, qtyPass: 10, qtyRework: 0, qtyScrap: 0 });
    const passed = eng.S.qc.at(-1)!;
    expect(eng.submitMovement({ ...base, fromProcess: "P05", toProcess: "P06", type: "NORMAL", qty: 10, refId: passed.id, operatorId: op("P05") }).errors).toEqual([]);
    const made = eng.submitProduction({ ...base, processId: "P06", operatorId: op("P06"), qtyInput: 10, qtyOk: 10, qtyRework: 0, qtyScrap: 0 });
    expect(made.errors).toEqual([]);
    expect(row(eng.S, "P06").oldestAt).toBeNull();
    expect(mins(row(eng.S, "P07").oldestAt)).toBe(mins(eng.S.prod.at(-1)!.timestamp));
  });
});
