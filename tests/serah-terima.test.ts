import { describe, expect, it } from "vitest";
import { poolStock, poolWaiting } from "@/domain/pool";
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
