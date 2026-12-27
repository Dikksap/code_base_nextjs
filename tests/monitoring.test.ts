import { describe, expect, it } from "vitest";
import { monitoringDaily, monitoringOrders, monitoringRecent, monitoringStages, monitoringTotals } from "@/domain/laporan/monitoring";
import type { Snapshot } from "@/domain/types";

const at = new Date("2026-12-20T03:00:00Z");
const base = { timestamp: at, status: "AKTIF" as const, batchId: "B", note: "", operatorId: "O1" };

const S: Snapshot = {
  products: [
    { id: "A", name: "Helm", variant: "Motif", color: "BOB", size: "Semua ukuran", active: true },
    { id: "B", name: "Helm", variant: "Solid", color: "Hitam", size: "Semua ukuran", active: true },
  ],
  processes: [], operators: [{ id: "O1", name: "Andi", processId: "P01", active: true }],
  pos: [
    { id: "PO-1", batchId: "B", productId: "A", target: 100, status: "In Progress" },
    { id: "PO-2", batchId: "B", productId: "B", target: 50, status: "Released" },
    { id: "PO-3", batchId: "B", productId: "B", target: 999, status: "Draft" },
  ],
  prod: [
    { ...base, id: "T1", poId: "PO-1", productId: "A", processId: "P04", qtyInput: 10, qtyOk: 9, qtyRework: 1, qtyScrap: 0 },
    { ...base, id: "T2", poId: "PO-2", productId: "B", processId: "P06", qtyInput: 5, qtyOk: 5, qtyRework: 0, qtyScrap: 0 },
    { ...base, id: "T3", poId: "PO-1", productId: "A", processId: "P01", qtyInput: 99, qtyOk: 99, qtyRework: 0, qtyScrap: 0, note: "Alokasi dari stok bersama (STK-1)" },
    { ...base, id: "T4", poId: "PO-1", productId: "A", processId: "P04", qtyInput: 7, qtyOk: 7, qtyRework: 0, qtyScrap: 0, status: "VOID" },
  ],
  mov: [], ship: [], rs: [], rsh: [], rws: [], checks: [],
  qc: [
    { ...base, id: "Q1", poId: "PO-1", productId: "A", stage: "QC 1", refId: "T1", qtyCheck: 9, qtyPass: 8, qtyRework: 1, qtyScrap: 0, note: "" },
    { ...base, id: "Q2", poId: "PO-1", productId: "A", stage: "QC 2", refId: "Q1", qtyCheck: 8, qtyPass: 7, qtyRework: 0, qtyScrap: 1, note: "" },
  ],
  fg: [
    { ...base, id: "FG-1", poId: "PO-1", productId: "A", qtyFg: 7, refQcId: "Q2", label: "Helm - Motif - BOB", note: "" },
  ],
  pool: [
    { ...base, id: "S1", stage: "Buffing", key: "", baseCoat: "", qtyInput: 20, qtyOk: 18, qtyScrap: 2, note: "" },
    { ...base, id: "S2", stage: "Basecoat", key: "Merah", baseCoat: "", qtyInput: 15, qtyOk: 14, qtyScrap: 1, note: "" },
  ],
};

describe("monitoring hasil produksi", () => {
  it("merangkum hasil per tahap dari stok bersama, produksi, QC, dan lot FG", () => {
    const stages = monitoringStages(S, {});
    const by = Object.fromEntries(stages.map((s) => [s.stage, s]));
    expect(by.Buffing).toMatchObject({ input: 20, ok: 18, rework: 0, scrap: 2 });
    expect(by.Basecoat).toMatchObject({ input: 15, ok: 14, scrap: 1 });
    expect(by.Topcoat).toMatchObject({ input: 10, ok: 9, rework: 1, scrap: 0 });
    expect(by.Assembly).toMatchObject({ input: 5, ok: 5 });
    expect(by["QC 1"]).toMatchObject({ input: 9, ok: 8, rework: 1, scrap: 0 });
    expect(by["QC 2"]).toMatchObject({ input: 8, ok: 7, scrap: 1 });
    const totals = monitoringTotals(S, {}, stages);
    expect(totals).toMatchObject({ input: 67, ok: 61, rework: 2, scrap: 4, fg: 7, reworkOpen: 0 });
    expect(totals.yield).toBeCloseTo(61 / 67);
  });

  it("mengikuti filter PO; stok bersama tidak ikut bila difilter per PO", () => {
    const stages = monitoringStages(S, { po: "PO-1" });
    expect(stages.find((s) => s.stage === "Buffing")).toMatchObject({ input: 0, ok: 0 });
    expect(stages.find((s) => s.stage === "Topcoat")).toMatchObject({ input: 10, ok: 9 });
    const orders = monitoringOrders(S, { po: "PO-1" });
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({ poId: "PO-1", target: 100, fgTotal: 7, fgPeriod: 7, reworkPeriod: 2, scrapPeriod: 1 });
  });

  it("mengelompokkan hasil harian dan menyaring transaksi terbaru", () => {
    const daily = monitoringDaily(S, {});
    expect(daily).toHaveLength(1);
    expect(daily[0]).toMatchObject({ day: "2026-12-20", input: 67, ok: 61, rework: 2, scrap: 4, fg: 7 });
    expect(daily[0]!.okByStage).toMatchObject({ Buffing: 18, Basecoat: 14, Topcoat: 9, "QC 1": 8, Assembly: 5, "QC 2": 7 });
    const recent = monitoringRecent(S, {});
    expect(recent.map((e) => e.id)).toEqual(["T2", "T1", "S2", "S1", "Q2", "Q1", "FG-1"]);
    expect(recent.find((e) => e.id === "T1")).toMatchObject({ kind: "Produksi", stage: "Topcoat", operator: "Andi" });
    expect(monitoringRecent(S, { from: "2026-12-21" })).toEqual([]);
  });
});
