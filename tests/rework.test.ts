import { describe, expect, it } from "vitest";
import { cardLots, cardTotals, isCard, rejectPid, workProcs } from "@/domain/rework";
import type { ReworkStepRow, RsRow, Snapshot } from "@/domain/types";

const at = new Date("2026-12-01T08:00:00Z");
const card: RsRow = {
  id: "RS-000001", timestamp: at, status: "AKTIF", kind: "Rework", stage: "QC 2", poId: "PO-1", batchId: "B1",
  productId: "PRD-1", productLabel: "", refId: "QC-000001", qty: 5, reason: "a", handling: "b", note: "", operatorId: "OP-007",
  causeProc: "P02", targetProc: "P02",
};
let n = 0;
const step = (proc: string, round: number, over: Partial<ReworkStepRow> = {}): ReworkStepRow => ({
  id: `RWS-${++n}`, timestamp: at, status: "AKTIF", cardId: card.id, proc, round, operatorId: "OP-001", productId: "",
  qtyOk: 0, qtyRework: 0, qtyScrap: 0, qtySendBack: 0, targetProc: "", causeProc: "", reason: "", handling: "", note: "", ...over,
});
const snap = (rws: ReworkStepRow[]) => ({ rs: [card], rws }) as unknown as Snapshot;
const lots = (rws: ReworkStepRow[]) => cardLots(snap(rws), card).map((l) => [l.proc, l.round, l.qty]);

describe("kartu rework", () => {
  it("mengenali titik tolakan dan divisi yang boleh dituju", () => {
    expect([rejectPid("QC 1"), rejectPid("QC 2"), rejectPid("Topcoat"), rejectPid("Assembly"), rejectPid("Buffing")])
      .toEqual(["P05", "P07", "P04", "P06", ""]);
    expect(workProcs("P05")).toEqual(["P01", "P02", "P03", "P04"]);
    expect(workProcs("P07")).toEqual(["P01", "P02", "P03", "P04", "P06"]);
    expect(workProcs("")).toEqual([]);
  });

  it("hanya baris rework yang punya divisi penyebab yang menjadi kartu", () => {
    expect(isCard(card)).toBe(true);
    expect(isCard({ ...card, causeProc: "" })).toBe(false);
    expect(isCard({ ...card, kind: "Scrap" })).toBe(false);
  });

  it("menghitung posisi dari langkah: maju, scrap, dan batal", () => {
    expect(cardLots(snap([]), card)).toEqual([{ cardId: card.id, proc: "P02", round: 1, qty: 5 }]);
    const s = step("P02", 1, { qtyOk: 3, qtyScrap: 1 });
    expect(lots([s])).toEqual([["P02", 1, 1], ["P03", 1, 3]]);
    expect(cardTotals(snap([s]), card)).toEqual({ open: 4, exited: 0, scrapped: 1, productId: "PRD-1" });
    expect(lots([{ ...s, status: "VOID" }])).toEqual([["P02", 1, 5]]);
  });

  it("keluar di titik tolakan, rework menambah putaran, kirim mundur tidak", () => {
    const path = ["P02", "P03", "P04", "P05"].map((p) => step(p, 1, { qtyOk: 5 }));
    const rest = [
      step("P06", 1, { qtyOk: 5, productId: "PRD-XL" }),
      step("P07", 1, { qtyOk: 2, qtyRework: 1, targetProc: "P04" }),
      step("P07", 1, { qtySendBack: 2, targetProc: "P06" }),
    ];
    const all = [...path, ...rest];
    expect(lots(all)).toEqual([["P04", 2, 1], ["P06", 1, 2]]);
    expect(cardTotals(snap(all), card)).toEqual({ open: 3, exited: 2, scrapped: 0, productId: "PRD-XL" });
  });
});
