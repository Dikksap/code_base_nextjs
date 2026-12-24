import { describe, expect, it } from "vitest";
import type { MesEngine, ReworkStepInput } from "@/domain/engine";
import { ledger } from "@/domain/ledger";
import { cardLots, cardTotals } from "@/domain/rework";
import { atQc1, base, op, PO, reason, rejectQc1 } from "./helpers/rework";

const runner = (eng: MesEngine) => (proc: string, over: Partial<ReworkStepInput> = {}) =>
  eng.submitReworkStep({
    cardId: eng.S.rs.find((r) => r.kind === "Rework")!.id, proc, round: 1, operatorId: op(proc),
    qtyOk: 0, qtyRework: 0, qtyScrap: 0, qtySendBack: 0, ...over,
  });
const rejected = (gap?: () => number) => {
  const eng = atQc1(gap);
  expect(rejectQc1(eng).errors).toEqual([]);
  return { eng, run: runner(eng) };
};

/** Kartu tolakan QC 2: 10 pcs lolos QC 1, dirakit XL, lalu 2 ditolak di QC 2 dengan penyebab Topcoat. */
function rejectedAtQc2() {
  const eng = atQc1();
  const topcoat = eng.S.prod.at(-1)!;
  const q1 = eng.submitQC({ ...base, stage: "QC 1", refId: topcoat.id, operatorId: op("P05"), qtyCheck: 10, qtyPass: 10, qtyRework: 0, qtyScrap: 0 });
  eng.submitMovement({ ...base, fromProcess: "P05", toProcess: "P06", type: "NORMAL", qty: 10, refId: q1.id!, operatorId: op("P05") });
  const asm = eng.submitProduction({ ...base, productId: "PRD-002", processId: "P06", operatorId: op("P06"), qtyInput: 10, qtyOk: 10, qtyRework: 0, qtyScrap: 0 });
  eng.submitMovement({ ...base, productId: "PRD-002", fromProcess: "P06", toProcess: "P07", type: "NORMAL", qty: 10, refId: asm.id!, operatorId: op("P06") });
  const q2 = eng.submitQC({
    ...base, productId: "PRD-002", stage: "QC 2", refId: asm.id!, operatorId: op("P07"), qtyCheck: 10, qtyPass: 8, qtyRework: 2, qtyScrap: 0,
    reworkLines: [{ ...reason, qty: 2, causeProc: "P04" }],
  });
  expect(q2.errors).toEqual([]);
  return { eng, run: runner(eng) };
}

describe("mengerjakan kartu", () => {
  it("maju tiap tahap dan keluar di titik tolakan sebagai QC 1 lolos", () => {
    const { eng, run } = rejected();
    expect(run("P04", { qtyOk: 3 }).errors).toEqual([]);
    expect(run("P05", { qtyOk: 2 }).errors).toEqual([]);
    expect(eng.S.qc.at(-1)).toMatchObject({ stage: "QC 1", qtyPass: 2, cardStepId: expect.any(String) });
    const L = ledger(eng.S, PO);
    expect([L.errors, L.diff, L.bal.P10, L.bal.P05]).toEqual([[], 0, 1, 9]);
    expect(eng.S.pos[0]!.status).not.toBe("Completed");
  });

  it("menolak jumlah melebihi sisa kartu dan operator divisi lain", () => {
    const { run } = rejected();
    expect(run("P04", { qtyOk: 4 }).errors).toEqual(["Jumlah melebihi sisa kartu di tahap ini (3 pcs)."]);
    expect(run("P04", { qtyOk: 1, operatorId: op("P02") }).errors).toEqual(["Operator OP-002 bertugas di P02, bukan P04."]);
  });

  it("menolak simpan ganda", () => {
    let gap = 660_000;
    const { run } = rejected(() => gap);
    gap = 1000;
    expect(run("P04", { qtyOk: 1 }).ok).toBe(true);
    expect(run("P04", { qtyOk: 1 }).errors[0]).toContain("duplikat");
  });

  it("menolak tanggal sebelum helm ditolak", () => {
    const { run } = rejected();
    expect(run("P04", { qtyOk: 3, tanggal: "2026-11-30" }).errors).toEqual(["Tanggal sebelum helm ditolak."]);
  });

  it("scrap saat rework tercatat dengan alasannya", () => {
    const { eng, run } = rejected();
    expect(run("P04", { qtyScrap: 3 }).errors).toEqual(["Pilih alasan scrap.", "Pilih rencana penanganan scrap."]);
    expect(run("P04", { qtyScrap: 3, scrapReason: "Retak", scrapHandling: "Dibuang" }).errors).toEqual([]);
    expect(eng.S.rs.at(-1)).toMatchObject({ kind: "Scrap", qty: 3, poId: PO, refId: eng.S.rws.at(-1)!.id });
    expect(ledger(eng.S, PO)).toMatchObject({ errors: [], diff: 0, scrap: 3 });
  });

  it("tolakan QC 2 yang gagal lagi di QC 1 tetap harus lolos QC 2", () => {
    const { eng, run } = rejectedAtQc2();
    const card = eng.S.rs.find((r) => r.kind === "Rework")!;
    expect(run("P04", { qtyOk: 2 }).errors).toEqual([]);
    expect(run("P05", { qtyRework: 2, causeProc: "P04", targetProc: "P04", ...reason }).errors).toEqual([]);
    expect(cardLots(eng.S, card)).toEqual([{ cardId: card.id, proc: "P04", round: 2, qty: 2 }]);
    for (const proc of ["P04", "P05"]) expect(run(proc, { round: 2, qtyOk: 2 }).errors).toEqual([]);
    expect(run("P06", { round: 2, qtyOk: 2 }).errors).toEqual(["Pilih ukuran yang ada di Master Produk."]);
    expect(run("P06", { round: 2, qtyOk: 2, size: "XL" }).errors).toEqual([]);
    expect(cardTotals(eng.S, card).exited).toBe(0);
    expect(run("P07", { round: 2, qtyOk: 2 }).errors).toEqual([]);
    expect(eng.S.fg.map((f) => [f.qtyFg, f.productId])).toEqual([[8, "PRD-002"], [2, "PRD-002"]]);
    expect(ledger(eng.S, PO)).toMatchObject({ errors: [], diff: 0, wip: 0 });
    expect(eng.S.pos[0]!.status).toBe("Completed");
  });

  it("kartu Assembly keluar lewat produksi P06 dan langsung menuju QC 2", () => {
    const eng = atQc1();
    const q1 = eng.submitQC({ ...base, stage: "QC 1", refId: eng.S.prod.at(-1)!.id, operatorId: op("P05"), qtyCheck: 10, qtyPass: 10, qtyRework: 0, qtyScrap: 0 });
    eng.submitMovement({ ...base, fromProcess: "P05", toProcess: "P06", type: "NORMAL", qty: 10, refId: q1.id!, operatorId: op("P05") });
    eng.submitProduction({ ...base, productId: "PRD-002", processId: "P06", operatorId: op("P06"), qtyInput: 10, qtyOk: 9, qtyRework: 1, qtyScrap: 0, reworkLines: [{ ...reason, qty: 1, causeProc: "P06" }] });
    expect(runner(eng)("P06", { qtyOk: 1, size: "XL" }).errors).toEqual([]);
    expect(eng.S.mov.at(-1)).toMatchObject({ fromProcess: "P06", toProcess: "P07", qty: 1 });
    expect(ledger(eng.S, PO)).toMatchObject({ errors: [], diff: 0 });
    expect(ledger(eng.S, PO).bal.P07).toBe(1);
  });
});

describe("membatalkan langkah", () => {
  const done = () => {
    const { eng, run } = rejected();
    const first = run("P04", { qtyOk: 3 }), second = run("P05", { qtyOk: 3 });
    expect([first.ok, second.ok]).toEqual([true, true]);
    return { eng, first: first.id!, second: second.id!, exit: eng.S.qc.at(-1)! };
  };

  it("hanya langkah terakhir", () => {
    const { eng, first, second } = done();
    expect(eng.cancel("rwstep", first, "salah").errors).toEqual([`Batalkan dulu langkah rework yang lebih baru (${second}).`]);
  });

  it("ikut membatalkan baris keluar dan mengembalikan unit ke rework", () => {
    const { eng, second, exit } = done();
    expect(eng.cancel("rwstep", second, "salah").errors).toEqual([]);
    expect(eng.S.qc.find((q) => q.id === exit.id)!.status).toBe("VOID");
    expect(ledger(eng.S, PO)).toMatchObject({ errors: [], diff: 0 });
    expect(ledger(eng.S, PO).bal.P10).toBe(3);
  });

  it("menolak pembatalan baris keluar secara langsung", () => {
    const { eng, second, exit } = done();
    expect(eng.cancel("qc", exit.id, "salah").errors).toEqual([`Batalkan lewat langkah rework ${second}.`]);
  });

  it("menolak bila unit yang keluar sudah dipindahkan", () => {
    const { eng, second, exit } = done();
    eng.submitMovement({ ...base, fromProcess: "P05", toProcess: "P06", type: "NORMAL", qty: 3, refId: exit.id, operatorId: op("P05") });
    expect(eng.cancel("rwstep", second, "salah").ok).toBe(false);
    expect(eng.S.rws.find((s) => s.id === second)!.status).toBe("AKTIF");
  });

  it("membatalkan scrap saat rework ikut membatalkan catatan scrap-nya", () => {
    const { eng, run } = rejected();
    const r = run("P04", { qtyScrap: 3, scrapReason: "Retak", scrapHandling: "Dibuang" });
    expect(eng.cancel("rwstep", r.id!, "salah").errors).toEqual([]);
    expect(eng.S.rs.at(-1)).toMatchObject({ kind: "Scrap", status: "VOID" });
    expect(ledger(eng.S, PO)).toMatchObject({ errors: [], scrap: 0 });
  });
});

describe("membatalkan langkah: perpindahan manual", () => {
  /** Kartu tolakan Topcoat yang sudah keluar, lalu operator mencatat sendiri perpindahannya ke QC 1. */
  const moved = () => {
    const eng = atQc1();
    // Batalkan perpindahan bawaan helper agar Topcoat bisa dicatat ulang dengan rework.
    expect(eng.cancel("mov", eng.S.mov.at(-1)!.id, "ulang").errors).toEqual([]);
    expect(eng.cancel("prod", eng.S.prod.at(-1)!.id, "ulang").errors).toEqual([]);
    const topcoat = eng.submitProduction({ ...base, processId: "P04", operatorId: op("P04"), qtyInput: 10, qtyOk: 7, qtyRework: 3, qtyScrap: 0, reworkLines: [{ ...reason, qty: 3, causeProc: "P04" }] });
    expect(topcoat.errors).toEqual([]);
    const step = runner(eng)("P04", { qtyOk: 3 });
    const exit = eng.S.prod.at(-1)!;
    const move = eng.submitMovement({ ...base, fromProcess: "P04", toProcess: "P05", type: "NORMAL", qty: 2, refId: exit.id, operatorId: op("P04") });
    expect([step.ok, move.ok]).toEqual([true, true]);
    return { eng, step: step.id!, exit, move: move.id! };
  };
  const status = (eng: MesEngine, id: string) => eng.S.mov.find((m) => m.id === id)!.status;

  it("menolak membatalkan langkah selama perpindahan manual masih memakai baris keluarnya", () => {
    const { eng, step, move } = moved();
    expect(eng.cancel("rwstep", step, "salah").ok).toBe(false);
    expect(status(eng, move)).toBe("AKTIF");
  });

  it("perpindahan manual bisa dibatalkan sendiri, lalu langkahnya, dengan audit tiap baris", () => {
    const { eng, step, exit, move } = moved();
    expect(eng.cancel("mov", move, "salah jumlah").errors).toEqual([]);
    expect(eng.cancel("rwstep", step, "salah").errors).toEqual([]);
    expect(eng.audit.filter((a) => a.action === "CANCEL").map((a) => a.record)).toEqual(expect.arrayContaining([move, step, exit.id]));
    expect(ledger(eng.S, PO)).toMatchObject({ errors: [], diff: 0 });
  });
});
