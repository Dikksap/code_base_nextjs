/** Data uji kartu rework: PO 10 pcs yang sudah dikerjakan Buffing..Topcoat dan menunggu QC 1. */
import { MesEngine } from "@/domain/engine";
import type { Snapshot } from "@/domain/types";

export const PO = "PO-2612-001";
const PROCS = ["Buffing", "Basecoat", "Decal", "Topcoat", "QC 1", "Assembly", "QC 2"];
export const op = (proc: string) => `OP-00${Number(proc.slice(1))}`;
export const base = { poId: PO, batchId: "B1", productId: "PRD-001" };
export const reason = { reason: "Cat tidak rata", handling: "Cat ulang" };

const empty = (): Snapshot => ({
  products: [
    { id: "PRD-001", name: "Helm", variant: "Solid", color: "Black Doff", size: "Semua ukuran", active: true },
    { id: "PRD-002", name: "Helm", variant: "Solid", color: "Black Doff", size: "XL", active: true },
  ],
  processes: PROCS.map((name, i) => ({ id: `P0${i + 1}`, name, kind: name.startsWith("QC") ? "QC" : "Produksi", active: true })),
  operators: PROCS.map((name, i) => ({ id: `OP-00${i + 1}`, name, processId: `P0${i + 1}`, active: true })),
  pos: [{ ...base, id: PO, target: 10, status: "Released" }],
  prod: [], mov: [], qc: [], fg: [], ship: [], rs: [], rsh: [], pool: [], rws: [], checks: [],
});

/** `gap`: jarak antar jam; bawaan 11 menit, di luar jendela pemeriksaan duplikat. */
export function atQc1(gap: () => number = () => 660_000): MesEngine {
  let now = Date.parse("2026-12-01T01:00:00Z");
  const eng = new MesEngine(empty(), () => new Date((now += gap())));
  for (const proc of ["P01", "P02", "P03", "P04"]) {
    const r = eng.submitProduction({ ...base, processId: proc, operatorId: op(proc), qtyInput: 10, qtyOk: 10, qtyRework: 0, qtyScrap: 0 });
    const m = eng.submitMovement({ ...base, fromProcess: proc, toProcess: `P0${Number(proc.slice(1)) + 1}`, type: "NORMAL", qty: 10, refId: r.id!, operatorId: op(proc) });
    if (!r.ok || !m.ok) throw new Error([...r.errors, ...m.errors].join("; "));
  }
  return eng;
}

/** QC 1 atas hasil Topcoat: `rework` pcs ditolak dengan penyebab `cause`. */
export function rejectQc1(eng: MesEngine, rework = 3, cause = "P04") {
  const source = eng.S.prod.find((r) => r.processId === "P04" && !r.cardStepId)!;
  return eng.submitQC({
    ...base, stage: "QC 1", refId: source.id, operatorId: op("P05"), qtyCheck: 10, qtyPass: 10 - rework,
    qtyRework: rework, qtyScrap: 0, reworkLines: [{ ...reason, qty: rework, causeProc: cause }],
  });
}
