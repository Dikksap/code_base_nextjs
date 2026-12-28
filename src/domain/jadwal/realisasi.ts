import { poolOutput } from "../pool";
import { P } from "../config";
import type { Snapshot } from "../types";
import { act, byId } from "../util";
import { effectiveDecal, type Capacity } from "./kapasitas";
import { buildCalendar, type CalendarDay } from "./kalender";
import { jakartaDay } from "./tanggal";

export const STAGES = [
  { name: "Buffing", pid: P.BUFFING },
  { name: "Basecoat", pid: P.BASECOAT },
  { name: "Decal", pid: P.DECAL },
  { name: "Topcoat", pid: P.TOPCOAT },
  { name: "QC 1", pid: P.QC1 },
  { name: "Assembly", pid: P.ASSEMBLY },
  { name: "QC 2", pid: P.QC2 },
] as const;
export type StageName = (typeof STAGES)[number]["name"];
export type PerStage = Record<StageName, number>;

export const zeroStages = (): PerStage => ({ Buffing: 0, Basecoat: 0, Decal: 0, Topcoat: 0, "QC 1": 0, Assembly: 0, "QC 2": 0 });

export interface Demand { totalTarget: number; motifTarget: number; need: number; decalCap: number; stageCap: PerStage }

/** Kebutuhan tiap tahap dan kapasitas per tahap; hanya PO yang bukan Draft/Cancelled. */
export function demand(S: Snapshot, cap: Capacity): Demand {
  let totalTarget = 0, motifTarget = 0;
  for (const po of S.pos) {
    if (po.status === "Draft" || po.status === "Cancelled") continue;
    totalTarget += po.target;
    if (byId(S.products, po.productId)?.variant === "Motif") motifTarget += po.target;
  }
  const decalCap = effectiveDecal(totalTarget, motifTarget, cap.used.DECAL_MOTIF, cap.used.DECAL_SOLID);
  return {
    totalTarget, motifTarget, decalCap,
    need: cap.yield > 0 ? Math.ceil(totalTarget / cap.yield - 1e-9) : 0,
    stageCap: {
      Buffing: cap.used.BUFFING, Basecoat: cap.used.BASECOAT, Decal: decalCap, Topcoat: cap.used.TOPCOAT,
      "QC 1": cap.used.QC1, Assembly: cap.used.ASSEMBLY, "QC 2": cap.used.QC2,
    },
  };
}

/** Hasil OK per tanggal Jakarta per tahap, dari baris AKTIF. */
export function actualByDay(S: Snapshot): Map<string, PerStage> {
  const out = new Map<string, PerStage>();
  const add = (at: Date, stage: StageName, qty: number) => {
    const day = jakartaDay(at);
    let row = out.get(day);
    if (!row) out.set(day, (row = zeroStages()));
    row[stage] += qty;
  };
  for (const o of poolOutput(S)) add(o.timestamp, o.stage, o.qty);
  for (const r of S.prod.filter(act)) {
    if (r.processId === P.TOPCOAT) add(r.timestamp, "Topcoat", r.qtyOk);
    if (r.processId === P.ASSEMBLY) add(r.timestamp, "Assembly", r.qtyOk);
  }
  for (const r of S.qc.filter(act)) add(r.timestamp, r.stage, r.qtyPass);
  return out;
}

export interface DayRow { day: string; factor: number; target: PerStage; actual: PerStage; cumTarget: PerStage; cumActual: PerStage }

/** Target dan realisasi harian dari tanggal mulai sampai `until` (inklusif). */
export function dailyRows(S: Snapshot, cap: Capacity, startDate: string, holidays: ReadonlySet<string>, until: string): DayRow[] {
  const { need, stageCap } = demand(S, cap);
  const actual = actualByDay(S);
  const cal: CalendarDay[] = buildCalendar(startDate, holidays);
  const cumTarget = zeroStages(), cumActual = zeroStages();
  const rows: DayRow[] = [];
  for (const d of cal) {
    if (d.day > until) break;
    const target = zeroStages();
    const act_ = actual.get(d.day) ?? zeroStages();
    for (const { name } of STAGES) {
      const c = stageCap[name];
      target[name] = Math.round(Math.min(need, d.cum * c) - Math.min(need, (d.cum - d.factor) * c) + 1e-9);
      cumTarget[name] += target[name];
      cumActual[name] += act_[name];
    }
    rows.push({ day: d.day, factor: d.factor, target, actual: { ...act_ }, cumTarget: { ...cumTarget }, cumActual: { ...cumActual } });
  }
  return rows;
}

export type StageStatus = "-" | "Sesuai" | "Mepet" | "Tertinggal";
export function stageStatus(cumTarget: number, cumActual: number): StageStatus {
  if (!cumTarget) return "-";
  const r = cumActual / cumTarget;
  return r >= 1 ? "Sesuai" : r >= 0.9 ? "Mepet" : "Tertinggal";
}
