import { describe, expect, it } from "vitest";
import { dashboard } from "@/domain/laporan/dashboard";
import type { Snapshot } from "@/domain/types";

const at = new Date("2026-12-20T03:00:00Z");
const base = { timestamp: at, status: "AKTIF" as const, batchId: "B", note: "", operatorId: "O" };

const S: Snapshot = {
  products: [
    { id: "A", name: "Helm", variant: "Motif", color: "BOB", size: "Semua ukuran", active: true },
    { id: "B", name: "Helm", variant: "Solid", color: "Hitam", size: "Semua ukuran", active: true },
  ],
  processes: [], operators: [],
  pos: [
    { id: "PO-1", batchId: "B", productId: "A", target: 100, status: "In Progress" },
    { id: "PO-2", batchId: "B", productId: "B", target: 50, status: "Released" },
    { id: "PO-3", batchId: "B", productId: "B", target: 999, status: "Draft" },
  ],
  prod: [
    { ...base, id: "T1", poId: "PO-1", productId: "A", processId: "P01", qtyInput: 20, qtyOk: 18, qtyRework: 0, qtyScrap: 2 },
    { ...base, id: "T2", poId: "PO-2", productId: "B", processId: "P01", qtyInput: 10, qtyOk: 10, qtyRework: 0, qtyScrap: 0 },
    { ...base, id: "T3", poId: "PO-1", productId: "A", processId: "P01", qtyInput: 7, qtyOk: 7, qtyRework: 0, qtyScrap: 0, status: "VOID" },
  ],
  mov: [], qc: [], fg: [], ship: [], rs: [], rsh: [], rws: [], checks: [],
  pool: [{ id: "S1", timestamp: at, status: "AKTIF", stage: "Buffing", key: "", baseCoat: "", qtyInput: 5, qtyOk: 5, qtyScrap: 0, operatorId: "O", note: "" }],
};
const downtime = [{ day: "2026-12-20", minutes: 30 }, { day: "2026-12-01", minutes: 15 }];

describe("dashboard", () => {
  it("menghitung semua PO, dengan stok bersama ikut WIP", () => {
    const d = dashboard(S, {}, downtime);
    expect(d.kpi).toMatchObject({ target: 150, wip: 18 + 10 + 5, scrap: 2, downtime: 45, activePo: 2 });
    expect(d.kpi.quality).toBeCloseTo(28 / 30);
    expect(d.wip[0]).toEqual({ stage: "Buffing", qty: 33 });
    expect(d.daily.at(-1)).toEqual({ day: "2026-12-20", values: [28, 0, 0, 0, 0, 0] });
  });

  it("mengikuti filter produk dan tanggal; stok bersama tidak ikut bila difilter per produk", () => {
    const d = dashboard(S, { varian: "Motif", from: "2026-12-02" }, downtime);
    expect(d.kpi).toMatchObject({ target: 100, wip: 18, downtime: 30, activePo: 1 });
    expect(d.output[0]).toEqual({ stage: "Buffing", input: 20, ok: 18 });
    expect(d.orders.map((o) => o.id)).toEqual(["PO-1"]);
  });
});
