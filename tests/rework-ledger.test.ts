import { describe, expect, it } from "vitest";
import { ledger } from "@/domain/ledger";
import { poRemain } from "@/domain/pool";
import { autoFromReturn, rsStatus } from "@/domain/rs";
import type { ReworkStepRow, Snapshot } from "@/domain/types";

const at = new Date("2026-12-01T08:00:00Z");
const base = { timestamp: at, status: "AKTIF" as const, poId: "PO-1", batchId: "B1", productId: "PRD-1", note: "", operatorId: "OP-001" };

/** PO target 10: P01..P04 ok 10, semua sudah dipindah sampai QC 1; QC 1 lolos 7, rework 3 menjadi kartu. */
function snap(): Snapshot {
  const procs = ["P01", "P02", "P03", "P04"];
  return {
    products: [], processes: [], operators: [],
    pos: [{ id: "PO-1", batchId: "B1", productId: "PRD-1", target: 10, status: "In Progress" }],
    prod: procs.map((p, i) => ({ ...base, id: `TRX-${i + 1}`, processId: p, qtyInput: 10, qtyOk: 10, qtyRework: 0, qtyScrap: 0 })),
    mov: procs.map((p, i) => ({ ...base, id: `MOV-${i + 1}`, fromProcess: p, toProcess: `P0${i + 2}`, type: "NORMAL" as const, qty: 10, refId: `TRX-${i + 1}` })),
    qc: [{ ...base, id: "QC-1", stage: "QC 1", refId: "TRX-4", qtyCheck: 10, qtyPass: 7, qtyRework: 3, qtyScrap: 0 }],
    fg: [], ship: [], pool: [], rsh: [], rws: [], checks: [],
    rs: [{ ...base, id: "RS-1", kind: "Rework", stage: "QC 1", productLabel: "", refId: "QC-1", qty: 3, reason: "a", handling: "b", causeProc: "P02", targetProc: "P02" }],
  };
}
const scrapStep: ReworkStepRow = {
  id: "RWS-1", timestamp: at, status: "AKTIF", cardId: "RS-1", proc: "P02", round: 1, operatorId: "OP-002", productId: "",
  qtyOk: 0, qtyRework: 0, qtyScrap: 3, qtySendBack: 0, targetProc: "", causeProc: "", reason: "", handling: "", note: "",
};

describe("saldo dengan kartu rework", () => {
  it("memindahkan unit kartu dari titik tolakan ke saldo rework", () => {
    const L = ledger(snap(), "PO-1");
    expect([L.errors, L.bal.P05, L.bal.P10, L.diff]).toEqual([[], 7, 3, 0]);
  });

  it("scrap kartu keluar dari rework, bukan dari divisi, dan membuka kebutuhan pengganti", () => {
    const S = snap();
    S.rws.push(scrapStep);
    const L = ledger(S, "PO-1");
    expect([L.errors, L.bal.P05, L.bal.P10, L.bal.P02, L.scrap, L.scrapBy.P02, L.diff]).toEqual([[], 7, 0, 0, 3, 3, 0]);
    expect(poRemain(S, S.pos[0]!)).toBe(3);
    expect(rsStatus(S, S.rs[0]!).status).toBe("Selesai");
  });

  it("baris keluar rework tidak dihitung dua kali terhadap batas QC", () => {
    const S = snap();
    S.rws.push({ ...scrapStep, proc: "P05", qtyScrap: 0, qtyOk: 3 });
    S.rs[0]!.targetProc = "P05";
    S.qc.push({ ...base, id: "QC-2", stage: "QC 1", refId: "RWS-1", qtyCheck: 3, qtyPass: 3, qtyRework: 0, qtyScrap: 0, cardStepId: "RWS-1" });
    const L = ledger(S, "PO-1");
    expect([L.errors, L.bal.P05, L.bal.P10, L.diff]).toEqual([[], 10, 0, 0]);
    expect(L.chkRef["QC 1|TRX-4"]).toBe(10);
  });

  it("perpindahan RETURN lama tidak menutup kartu", () => {
    const S = snap();
    S.mov.push({ ...base, id: "MOV-9", fromProcess: "P05", toProcess: "P10", type: "REWORK", qty: 3, refId: "QC-1" });
    expect(autoFromReturn(S, { id: "MOV-10", refId: "MOV-9", qty: 3, operatorId: "" }, (n) => `PNG-${n}`, at)).toEqual([]);
  });
});
