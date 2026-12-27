import { describe, expect, it } from "vitest";
import { byStage } from "../src/domain/laporan/produksi";
import type { Snapshot } from "../src/domain/types";

const empty: Snapshot = { products: [], processes: [], operators: [], pos: [], prod: [], mov: [], qc: [], fg: [], ship: [], rs: [], rsh: [], pool: [], rws: [], checks: [] };

describe("laporan per tahapan", () => {
  it("menghitung Buffing dari hasil stasiun (stok bersama), termasuk yang belum dialokasikan ke PO", () => {
    const S: Snapshot = {
      ...empty,
      pool: [{ id: "STK-1", timestamp: new Date("2026-12-22T01:00:00Z"), status: "AKTIF", stage: "Buffing", key: "", baseCoat: "", qtyInput: 100, qtyOk: 96, qtyScrap: 4, operatorId: "OPR", note: "" }],
    };
    expect(byStage(S, {}).find((r) => r.stage === "Buffing")).toMatchObject({ input: 100, ok: 96, scrap: 4 });
  });
});
