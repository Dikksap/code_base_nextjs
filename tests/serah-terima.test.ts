import { describe, expect, it } from "vitest";
import type { CheckInput } from "@/domain/check";
import type { MesEngine } from "@/domain/engine";
import { poolHeld, poolStock, poolWaiting } from "@/domain/pool";
import { cardLots } from "@/domain/rework";
import { stageOptions } from "@/domain/stage";
import { newEngine, passAll, stage, W } from "./helpers/pool";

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
