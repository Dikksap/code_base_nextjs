import { describe, expect, it, vi } from "vitest";
import type { CheckInput } from "@/domain/check";
import type { MesEngine, ReworkStepInput } from "@/domain/engine";
import { poolHeld, poolRejects, poolStock, poolWaiting } from "@/domain/pool";
import { cardLots } from "@/domain/rework";
import { stageOptions } from "@/domain/stage";
import { newEngine, passAll, stage, W } from "./helpers/pool";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
const { reworkQueue } = await import("@/features/mes/queries");

describe("saldo stok bersama", () => {
  it("hasil Buffing belum bisa dipakai sebelum diperiksa, tetapi mengurangi kebutuhan", () => {
    const eng = newEngine();
    expect(stage(eng, "P01", { qty: 72 }).errors).toEqual([]);
    expect(eng.S.pool.at(-1)!.needsCheck).toBe(true);
    expect(poolStock(eng.S).buf).toBe(0);
    expect(poolWaiting(eng.S)).toMatchObject([{ stage: "Buffing", key: "", qty: 72 }]);
    expect(stageOptions(eng.S, W, "P01").sisa).toBe(28);
    expect(stage(eng, "P01", { qty: 29 }).errors[0]).toContain("(28 pcs)");
    expect(stage(eng, "P02", { pick: "White", qty: 72 }).errors[0]).toContain("(0 pcs)");
  });

  it("stok lama tanpa needsCheck langsung bisa dipakai", () => {
    const eng = newEngine();
    eng.S.pool.push({ id: "POOL-000001", stage: "Buffing", key: "", baseCoat: "", qtyInput: 10, qtyOk: 10, qtyScrap: 0, operatorId: "OP-001", note: "", status: "AKTIF", timestamp: new Date("2026-12-01T00:00:00Z") });
    expect([poolStock(eng.S).buf, poolWaiting(eng.S)]).toEqual([10, []]);
  });

  it("setelah lolos, stok bisa dipakai", () => {
    const eng = newEngine();
    stage(eng, "P01", { qty: 72 });
    passAll(eng);
    expect(stage(eng, "P02", { pick: "White", qty: 72 }).errors).toEqual([]);
  });
});

const reasons = { reason: "Cat tidak rata", handling: "Amplas ulang" };
/** 72 lolos Buffing, 72 selesai Basecoat, belum diperiksa Decal. */
function atDecal(gap?: () => number) {
  const eng = newEngine(gap);
  stage(eng, "P01", { qty: 72 });
  passAll(eng);
  expect(stage(eng, "P02", { pick: "White", qty: 72 }).errors).toEqual([]);
  return eng;
}
const check = (eng: MesEngine, over: Partial<CheckInput> = {}) => eng.submitCheck({
  stage: "Basecoat", key: "White", operatorId: "OP-003", qtyPass: 50, qtyRework: 22, qtyScrap: 0, targetProc: "P01", ...reasons, ...over,
});
const card = (eng: MesEngine) => eng.S.rs.find((r) => r.kind === "Rework")!;

describe("periksa terima", () => {
  it("72: lolos 50, 22 kembali ke Buffing", () => {
    const eng = atDecal();
    expect(check(eng).errors).toEqual([]);
    expect(poolStock(eng.S).cat.White).toBe(50);
    expect(poolWaiting(eng.S)).toEqual([]);
    expect(card(eng)).toMatchObject({ poId: "", stage: "Decal", causeProc: "P02", targetProc: "P01", qty: 22 });
    expect(cardLots(eng.S, card(eng))).toMatchObject([{ proc: "P01", qty: 22 }]);
    expect(poolHeld(eng.S)).toBe(22);
  });

  it("memakai tanggal manual dan menolak tanggal sebelum hasil dikerjakan", () => {
    const eng = atDecal();
    expect(check(eng, { tanggal: "2026-11-30" }).errors).toEqual(["Tanggal sebelum hasil dikerjakan."]);
    expect(check(eng, { tanggal: "2026-12-05" }).errors).toEqual([]);
    expect(eng.S.checks.at(-1)!.timestamp.getDate()).toBe(5);
    expect(card(eng).timestamp.getDate()).toBe(5);
  });

  it("boleh sebagian", () => {
    const eng = atDecal();
    expect(check(eng, { qtyPass: 30, qtyRework: 0 }).errors).toEqual([]);
    expect(poolWaiting(eng.S)).toMatchObject([{ qty: 42 }]);
  });

  it("menolak jumlah melebihi yang menunggu", () => {
    expect(check(atDecal(), { qtyPass: 73, qtyRework: 0 }).errors).toEqual(["Jumlah melebihi yang menunggu diperiksa (72 pcs)."]);
  });

  it("menolak operator divisi lain", () => {
    expect(check(atDecal(), { operatorId: "OP-002" }).errors).toEqual(["Operator OP-002 bertugas di P02, bukan P03."]);
  });

  it("mewajibkan alasan rework", () => {
    expect(check(atDecal(), { reason: "" }).errors).toEqual(["Pilih alasan rework."]);
  });

  it("menolak tujuan sesudah divisi pembuat", () => {
    expect(check(atDecal(), { targetProc: "P03" }).errors).toEqual(["Divisi penyebab/tujuan tidak berlaku untuk titik tolakan ini."]);
  });

  it("membebankan scrap ke divisi penyebab", () => {
    const eng = atDecal();
    expect(check(eng, { qtyPass: 70, qtyRework: 0, qtyScrap: 2, scrapReason: "Retak / pecah", scrapHandling: "Dibuang ke limbah" }).errors).toEqual([]);
    expect(eng.S.rs.at(-1)).toMatchObject({ kind: "Scrap", stage: "Basecoat", qty: 2, poId: "" });
  });

  it("menolak simpan ganda", () => {
    let gap = 660_000;
    const eng = atDecal(() => gap);
    gap = 60_000;
    expect(check(eng, { qtyPass: 10, qtyRework: 0 }).ok).toBe(true);
    expect(check(eng, { qtyPass: 10, qtyRework: 0 }).errors[0]).toContain("duplikat");
  });

  it("pembatalan mengembalikan 72 ke menunggu", () => {
    const eng = atDecal();
    const id = check(eng).id!;
    expect(eng.cancel("check", id, "salah").errors).toEqual([]);
    expect(eng.S.checks.at(-1)!.status).toBe("VOID");
    expect(card(eng).status).toBe("VOID");
    expect(poolWaiting(eng.S)).toMatchObject([{ qty: 72 }]);
  });

  it("menolak pembatalan bila hasil lolosnya sudah dipakai", () => {
    const eng = atDecal();
    const id = check(eng).id!;
    expect(stage(eng, "P03", { pick: "DG1", qty: 50 }).errors).toEqual([]);
    const res = eng.cancel("check", id, "salah");
    expect([res.ok, res.errors.join(" ")]).toEqual([false, expect.stringContaining("sudah dipakai")]);
    expect(eng.S.checks.at(-1)!.status).toBe("AKTIF");
  });

  it("menolak pembatalan bila kartunya sudah dikerjakan", () => {
    const eng = atDecal();
    const id = check(eng).id!;
    eng.S.rws.push({ id: "RWS-000001", timestamp: new Date("2026-12-02T00:00:00Z"), status: "AKTIF", cardId: card(eng).id, proc: "P01", round: 1, operatorId: "OP-001", productId: "", qtyOk: 22, qtyRework: 0, qtyScrap: 0, qtySendBack: 0, targetProc: "", causeProc: "", reason: "", handling: "", note: "" });
    expect(eng.cancel("check", id, "salah").errors.join(" ")).toContain("Batalkan langkah rework");
  });
});

const step = (eng: MesEngine, proc: string, operatorId: string, over: Partial<ReworkStepInput>) =>
  eng.submitReworkStep({ cardId: card(eng).id, proc, round: 1, operatorId, qtyOk: 0, qtyRework: 0, qtyScrap: 0, qtySendBack: 0, ...over });
/** 22 sudah diampelas Buffing dan dicat ulang Basecoat; menunggu diperiksa Decal lagi. */
function backAtDecal() {
  const eng = atDecal();
  check(eng);
  expect(step(eng, "P01", "OP-001", { qtyOk: 22 }).errors).toEqual([]);
  expect(step(eng, "P02", "OP-002", { qtyOk: 22 }).errors).toEqual([]);
  return eng;
}

describe("kartu stok bersama", () => {
  it("Buffing → Basecoat → diperiksa lagi oleh Decal", () => {
    const eng = backAtDecal();
    expect(poolStock(eng.S).cat.White).toBe(50);
    expect(step(eng, "P03", "OP-003", { qtyOk: 22 }).errors).toEqual([]);
    expect(poolStock(eng.S).cat.White).toBe(72);
    expect(poolHeld(eng.S)).toBe(0);
    expect([eng.S.prod, eng.S.qc]).toEqual([[], []]);
  });

  it("ditolak lagi menambah putaran tanpa kehilangan batok", () => {
    const eng = backAtDecal();
    expect(step(eng, "P03", "OP-003", { qtyOk: 20, qtyRework: 2, targetProc: "P02", causeProc: "P02", ...reasons }).errors).toEqual([]);
    expect(cardLots(eng.S, card(eng))).toMatchObject([{ proc: "P02", round: 2, qty: 2 }]);
    expect([poolStock(eng.S).cat.White, poolHeld(eng.S)]).toEqual([70, 2]);
  });

  it("menolak rework di tengah jalur", () => {
    const eng = atDecal();
    check(eng);
    step(eng, "P01", "OP-001", { qtyOk: 22 });
    expect(step(eng, "P02", "OP-002", { qtyRework: 1, targetProc: "P01", causeProc: "P01", ...reasons }).errors).toEqual(["Rework lagi hanya saat diperiksa ulang."]);
  });

  it("membebankan scrap saat diperiksa ulang ke divisi penyebab", () => {
    const eng = backAtDecal();
    expect(step(eng, "P03", "OP-003", { qtyScrap: 1, scrapReason: "Retak / pecah", scrapHandling: "Dibuang ke limbah" }).errors).toEqual([]);
    expect(eng.S.rs.at(-1)).toMatchObject({ kind: "Scrap", stage: "Basecoat", qty: 1 });
  });

  it("pembatalan langkah periksa ulang mengembalikan saldo", () => {
    const eng = backAtDecal();
    const id = step(eng, "P03", "OP-003", { qtyOk: 22 }).id!;
    expect(eng.cancel("rwstep", id, "salah").errors).toEqual([]);
    expect(poolStock(eng.S).cat.White).toBe(50);
  });

  it("menolak pembatalan langkah yang hasilnya sudah dipakai", () => {
    const eng = backAtDecal();
    const id = step(eng, "P03", "OP-003", { qtyOk: 22 }).id!;
    expect(stage(eng, "P03", { pick: "DG1", qty: 72 }).errors).toEqual([]);
    expect(eng.cancel("rwstep", id, "salah").errors.join(" ")).toContain("sudah dipakai");
  });

  it("muncul di antrean pemeriksa sebagai periksa ulang", () => {
    const eng = backAtDecal();
    expect(reworkQueue(eng.S, "P03", new Date("2026-12-02T00:00:00Z"))).toMatchObject([{ qty: 22, pool: true, inspection: true, origin: "Stok bersama · cat dasar White" }]);
  });
});

/** 72 lolos sampai Basecoat, 72 selesai Decal, belum diperiksa Topcoat. */
function atTopcoat() {
  const eng = atDecal();
  check(eng, { qtyPass: 72, qtyRework: 0 });
  expect(stage(eng, "P03", { pick: "DG1", qty: 72 }).errors).toEqual([]);
  return eng;
}

describe("dua serah terima lain", () => {
  it("Buffing diperiksa Basecoat: rework kembali ke Buffing dan diperiksa ulang", () => {
    const eng = newEngine();
    stage(eng, "P01", { qty: 72 });
    expect(check(eng, { stage: "Buffing", key: "", operatorId: "OP-002", qtyPass: 70, qtyRework: 2, targetProc: "P01" }).errors).toEqual([]);
    expect(step(eng, "P01", "OP-001", { qtyOk: 2 }).errors).toEqual([]);
    expect(step(eng, "P02", "OP-002", { qtyOk: 2 }).errors).toEqual([]);
    expect([poolStock(eng.S).buf, poolHeld(eng.S)]).toEqual([72, 0]);
  });

  it("Decal diperiksa Topcoat: rework lewat Basecoat dan Decal", () => {
    const eng = atTopcoat();
    expect(check(eng, { stage: "Decal", key: "DG1", operatorId: "OP-004", qtyPass: 60, qtyRework: 12, targetProc: "P02" }).errors).toEqual([]);
    expect(poolStock(eng.S).decal.DG1).toBe(60);
    for (const [proc, operator] of [["P02", "OP-002"], ["P03", "OP-003"], ["P04", "OP-004"]] as const) {
      expect(step(eng, proc, operator, { qtyOk: 12 }).errors).toEqual([]);
    }
    expect([poolStock(eng.S).decal.DG1, poolHeld(eng.S)]).toEqual([72, 0]);
  });

  it("Decal yang menunggu atau direwok mengurangi kebutuhan Decal", () => {
    const eng = atTopcoat();
    expect(stageOptions(eng.S, W, "P03").choices[0]!.label).toContain("kebutuhan: 28");
    check(eng, { stage: "Decal", key: "DG1", operatorId: "OP-004", qtyPass: 60, qtyRework: 12, targetProc: "P02" });
    expect(stageOptions(eng.S, W, "P03").choices[0]!.label).toContain("kebutuhan: 28");
    expect(stage(eng, "P03", { pick: "DG1", qty: 29 }).errors).toHaveLength(1);
  });

  it("kartu dari periksa Decal menyebut kelompok decal", () => {
    const eng = atTopcoat();
    check(eng, { stage: "Decal", key: "DG1", operatorId: "OP-004", qtyPass: 60, qtyRework: 12, targetProc: "P02" });
    expect(reworkQueue(eng.S, "P02", new Date("2026-12-02T00:00:00Z"))[0]!.origin).toBe("Stok bersama · cat dasar White · decal DG1");
  });
});

const own = { reworkReason: "Cat tidak rata", reworkHandling: "Amplas ulang", scrapReason: "Retak / pecah", scrapHandling: "Dibuang ke limbah" };

describe("reject hasil sendiri saat input", () => {
  it("Buffing: rework dan scrap tidak ikut menunggu diperiksa, tetapi tetap tercatat", () => {
    const eng = newEngine();
    expect(stage(eng, "P01", { qty: 72, rework: 5, scrap: 2, ...own }).errors).toEqual([]);
    expect(poolWaiting(eng.S)).toMatchObject([{ qty: 65 }]);
    expect(cardLots(eng.S, card(eng))).toMatchObject([{ proc: "P01", qty: 5 }]);
    expect(eng.S.rs.map((r) => [r.kind, r.stage, r.qty]).sort()).toEqual([["Rework", "Basecoat", 5], ["Scrap", "Buffing", 2]]);
    expect(poolHeld(eng.S)).toBe(70);
    expect(poolRejects(eng.S).reduce((t, r) => [t[0]! + r.rework, t[1]! + r.scrap], [0, 0])).toEqual([5, 2]);
    expect(reworkQueue(eng.S, "P01", new Date("2026-12-02T00:00:00Z"))[0]).toMatchObject({ rejectStage: "input Buffing", inspection: false });
  });

  it("selesai direwok, lalu diperiksa divisi berikutnya sebelum bisa dipakai", () => {
    const eng = newEngine();
    stage(eng, "P01", { qty: 72, rework: 5, ...own });
    expect(step(eng, "P01", "OP-001", { qtyOk: 5 }).errors).toEqual([]);
    expect(poolStock(eng.S).buf).toBe(0);
    expect(step(eng, "P02", "OP-002", { qtyOk: 5 }).errors).toEqual([]);
    expect([poolStock(eng.S).buf, poolHeld(eng.S)]).toEqual([5, 67]);
  });

  it("Basecoat bisa mengembalikan ke Buffing", () => {
    const fresh = newEngine();
    stage(fresh, "P01", { qty: 72 });
    passAll(fresh);
    expect(stage(fresh, "P02", { pick: "White", qty: 72, rework: 4, reworkTarget: "P01", ...own }).errors).toEqual([]);
    expect(card(fresh)).toMatchObject({ stage: "Decal", causeProc: "P02", targetProc: "P01", qty: 4 });
    expect(poolWaiting(fresh.S)).toMatchObject([{ stage: "Basecoat", qty: 68 }]);
    expect(reworkQueue(fresh.S, "P01", new Date("2026-12-02T00:00:00Z"))[0]!.origin).toBe("Stok bersama · cat dasar White");
  });

  it("Decal: kartu menyebut decal dan menolak tujuan sesudah Decal", () => {
    const eng = atDecal();
    check(eng, { qtyPass: 72, qtyRework: 0 });
    expect(stage(eng, "P03", { pick: "DG1", qty: 10, rework: 3, reworkTarget: "P04", ...own }).errors).toEqual(["Divisi penyebab/tujuan tidak berlaku untuk titik tolakan ini."]);
    expect(stage(eng, "P03", { pick: "DG1", qty: 10, rework: 3, ...own }).errors).toEqual([]);
    expect(reworkQueue(eng.S, "P03", new Date("2026-12-02T00:00:00Z"))[0]!.origin).toBe("Stok bersama · cat dasar White · decal DG1");
  });

  it("rework ikut membatasi kebutuhan dan wajib beralasan", () => {
    const eng = newEngine();
    expect(stage(eng, "P01", { qty: 101, rework: 5, ...own }).errors[0]).toContain("(100 pcs)");
    expect(stage(eng, "P01", { qty: 10, rework: 5 }).errors).toContain("Pilih alasan rework.");
  });
});
