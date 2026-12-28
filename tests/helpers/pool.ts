/** Data uji serah terima: satu PO 100 pcs Helm Solid Black Doff (cat White, decal DG1). */
import { MesEngine } from "@/domain/engine";
import { poolWaiting } from "@/domain/pool";
import { colorMap, runStage, type StageInput } from "@/domain/stage";
import type { Snapshot } from "@/domain/types";

const PROCS = ["Buffing", "Basecoat", "Decal", "Topcoat", "QC 1", "Assembly", "QC 2"];
export const W = colorMap([{ productName: "Helm", variant: "Solid", color: "Black Doff", baseCoat: "White", decalGroup: "DG1" }]);

const empty = (): Snapshot => ({
  products: [{ id: "PRD-001", name: "Helm", variant: "Solid", color: "Black Doff", size: "Semua ukuran", active: true }],
  processes: PROCS.map((name, i) => ({ id: `P0${i + 1}`, name, kind: name.startsWith("QC") ? "QC" : "Produksi", active: true })),
  operators: PROCS.map((name, i) => ({ id: `OP-00${i + 1}`, name, processId: `P0${i + 1}`, active: true })),
  pos: [{ id: "PO-2612-001", batchId: "B1", productId: "PRD-001", target: 100, status: "Released" }],
  prod: [], mov: [], qc: [], fg: [], ship: [], rs: [], rsh: [], pool: [], rws: [], checks: [],
});

/** Jam maju 11 menit tiap panggilan, di luar jendela pemeriksaan duplikat. */
export function newEngine(gap: () => number = () => 660_000): MesEngine {
  let now = Date.parse("2026-12-01T01:00:00Z");
  return new MesEngine(empty(), () => new Date((now += gap())));
}

const clocks = new WeakMap<MesEngine, number>();
export function stage(eng: MesEngine, proc: string, over: Partial<StageInput>) {
  const at = (clocks.get(eng) ?? Date.parse("2026-12-01T01:00:00Z")) + 660_000;
  clocks.set(eng, at);
  let i = 0;
  return runStage(eng, W, { proc, operatorId: `OP-00${Number(proc.slice(1))}`, qty: 0, ...over }, {}, () => new Date(at + i++));
}

/** Loloskan semua yang menunggu diperiksa. */
export function passAll(eng: MesEngine) {
  for (const lot of poolWaiting(eng.S)) {
    eng.S.checks.push({
      id: `PRK-${String(eng.S.checks.length + 1).padStart(6, "0")}`, timestamp: lot.oldestAt, status: "AKTIF",
      stage: lot.stage, key: lot.key, baseCoat: lot.baseCoat, qtyPass: lot.qty, qtyRework: 0, qtyScrap: 0,
      operatorId: "OP-000", note: "",
    });
  }
}
