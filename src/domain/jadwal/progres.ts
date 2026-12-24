/** Jadwal vs realisasi per PO. */
import type { Snapshot } from "../types";
import { act, sum } from "../util";
import { buildSchedule, type PoPlan } from "./jadwal";
import type { Capacity } from "./kapasitas";
import { jakartaDay } from "./tanggal";
import type { ScheduleSettings } from "./types";

export type ProgressStatus = "Belum waktunya" | "Dalam jadwal" | "Lewat jadwal" | "Selesai" | "Selesai terlambat";

export interface PoProgress {
  poId: string; start: string | null; end: string | null; deadline: string | null;
  target: number; done: number; finishedOn: string | null; status: ProgressStatus;
}

/**
 * Rencana dihitung dari target penuh (tanpa mengurangi barang jadi), supaya tanggalnya tidak bergeser
 * saat produksi berjalan. Realisasi = barang lolos QC 2.
 */
export function poProgress(
  S: Snapshot, cap: Capacity, settings: ScheduleSettings, holidays: ReadonlySet<string>,
  plans: Record<string, PoPlan>, today: string,
): PoProgress[] {
  const baseline: Snapshot = {
    ...S, fg: [], pos: S.pos.map((p) => (p.status === "Completed" ? { ...p, status: "In Progress" as const } : p)),
  };
  return buildSchedule(baseline, cap, settings, holidays, plans).map((r) => {
    const target = S.pos.find((p) => p.id === r.poId)!.target;
    const lots = S.fg.filter((f) => act(f) && f.poId === r.poId);
    const done = sum(lots, (f) => f.qtyFg);
    const finishedOn = done >= target ? lots.map((f) => jakartaDay(f.timestamp)).sort().at(-1) ?? null : null;
    const status: ProgressStatus = finishedOn ? (r.endDate && finishedOn > r.endDate ? "Selesai terlambat" : "Selesai")
      : r.endDate && today > r.endDate ? "Lewat jadwal"
      : done > 0 || (r.startDate && today >= r.startDate) ? "Dalam jadwal" : "Belum waktunya";
    return { poId: r.poId, start: r.startDate, end: r.endDate, deadline: r.deadline, target, done, finishedOn, status };
  });
}
