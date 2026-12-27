import { poolRejects } from "../pool";
import { STAGES, dailyRows, type DayRow, type StageName } from "../jadwal/realisasi";
import type { Capacity } from "../jadwal/kapasitas";
import { dayName, jakartaDay } from "../jadwal/tanggal";
import type { Snapshot } from "../types";
import { act, sum } from "../util";

export const DOWNTIME_CAUSES = ["Kerusakan Mesin", "Setup / Changeover", "Material Habis", "Listrik Padam", "Tidak Ada Operator", "Maintenance", "Lainnya"] as const;

export interface DowntimeRow { day: string; processId: string; minutes: number; cause: string }
export interface VarianceNoteRow { day: string; stage: string; reason: string }
export interface SelisihInput {
  S: Snapshot; cap: Capacity; startDate: string; holidays: ReadonlySet<string>;
  downtime: DowntimeRow[]; notes: VarianceNoteRow[];
}

/** Unit tidak lolos (rework + scrap) pada satu tahap dalam rentang tanggal Jakarta. */
function rejects(S: Snapshot, i: number, from: string, to: string): number {
  const { name, pid } = STAGES[i]!;
  const within = (at: Date) => { const d = jakartaDay(at); return d >= from && d <= to; };
  if (i < 3) return sum(poolRejects(S).filter((r) => r.stage === name && within(r.timestamp)), (r) => r.rework + r.scrap);
  if (name === "QC 1" || name === "QC 2") return sum(S.qc.filter((r) => act(r) && r.stage === name && within(r.timestamp)), (r) => r.qtyRework + r.qtyScrap);
  return sum(S.prod.filter((r) => act(r) && r.processId === pid && within(r.timestamp)), (r) => r.qtyRework + r.qtyScrap);
}

export interface SelisihStage {
  stage: StageName; target: number; actual: number; gap: number;
  dtMinutes: number; perMinute: number; lostDowntime: number; lostQc: number; upstream: number; unexplained: number;
  topCause: string; notes: string;
}

function breakdown(
  input: SelisihInput, i: number, from: string, to: string,
  target: number, actual: number, prevActual: number | null, decalCap: number,
): SelisihStage {
  const { name, pid } = STAGES[i]!;
  const used = input.cap.used;
  const stageCap = [used.BUFFING, used.BASECOAT, decalCap, used.TOPCOAT, used.QC1, used.ASSEMBLY, used.QC2][i]!;
  const perMinute = stageCap / (input.cap.workHours * 60);
  const gap = Math.max(0, target - actual);
  const dt = input.downtime.filter((d) => d.processId === pid && d.day >= from && d.day <= to);
  const dtMinutes = sum(dt, (d) => d.minutes);
  const lostDowntime = Math.min(gap, Math.round(dtMinutes * perMinute));
  const lostQc = Math.min(gap - lostDowntime, rejects(input.S, i, from, to));
  const shortage = prevActual === null ? 0 : Math.max(0, target - prevActual);
  const upstream = Math.min(gap - lostDowntime - lostQc, shortage);
  const byCause = DOWNTIME_CAUSES.map((c) => ({ c, m: sum(dt.filter((d) => d.cause === c), (d) => d.minutes) }));
  const top = byCause.reduce((a, b) => (b.m > a.m ? b : a));
  const notes = [...new Set(input.notes.filter((n) => n.stage === name && n.day >= from && n.day <= to).map((n) => n.reason))].join("; ");
  return {
    stage: name, target, actual, gap, dtMinutes, perMinute, lostDowntime, lostQc, upstream,
    unexplained: gap - lostDowntime - lostQc - upstream,
    topCause: top.m > 0 ? `${top.c} (${top.m} mnt)` : "-", notes: notes || "-",
  };
}

export interface SelisihReport {
  stages: SelisihStage[];
  total: { dtMinutes: number; lostDowntime: number; lostQc: number; unexplained: number };
  matrix: { cause: string; minutes: number[]; total: number }[];
  matrixTotals: number[];
  summary: { label: string; units: number; pct: number }[];
}

export function analyzeSelisih(input: SelisihInput, from: string, to: string, decalCap: number): SelisihReport {
  const rows = dailyRows(input.S, input.cap, input.startDate, input.holidays, to).filter((r) => r.day >= from);
  const total = (f: (r: DayRow) => number) => sum(rows, f);
  const stages = STAGES.map(({ name }, i) =>
    breakdown(input, i, from, to,
      total((r) => r.target[name]), total((r) => r.actual[name]),
      i === 0 ? null : total((r) => r.actual[STAGES[i - 1]!.name]), decalCap));
  const t = {
    dtMinutes: sum(stages, (s) => s.dtMinutes), lostDowntime: sum(stages, (s) => s.lostDowntime),
    lostQc: sum(stages, (s) => s.lostQc), unexplained: sum(stages, (s) => s.unexplained),
  };
  const matrix = DOWNTIME_CAUSES.map((cause) => {
    const minutes = STAGES.map(({ pid }) => sum(input.downtime.filter((d) => d.cause === cause && d.processId === pid && d.day >= from && d.day <= to), (d) => d.minutes));
    return { cause, minutes, total: sum(minutes, (m) => m) };
  });
  const all = t.lostDowntime + t.lostQc + t.unexplained;
  const share = (label: string, units: number) => ({ label, units, pct: all ? units / all : 0 });
  return {
    stages, total: t, matrix,
    matrixTotals: STAGES.map((_, i) => sum(matrix, (m) => m.minutes[i]!)),
    summary: [share("Downtime", t.lostDowntime), share("Tidak lolos QC", t.lostQc), share("Belum terjelaskan", t.unexplained)],
  };
}

export interface RiwayatRow extends SelisihStage {
  day: string; dayName: string; status: "Tercapai" | "Tidak tercapai" | "Tanpa target";
  dtDetail: string; explanation: string;
}

/** Satu baris per tanggal per tahap, terbaru di atas. */
export function riwayatSelisih(input: SelisihInput, until: string, decalCap: number): RiwayatRow[] {
  const rows = dailyRows(input.S, input.cap, input.startDate, input.holidays, until).reverse();
  return rows.flatMap((r) =>
    STAGES.map(({ name, pid }, i): RiwayatRow => {
      const prev = i === 0 ? null : STAGES[i - 1]!.name;
      const b = breakdown(input, i, r.day, r.day, r.target[name], r.actual[name], prev ? r.actual[prev] : null, decalCap);
      const status = b.target === 0 ? "Tanpa target" : b.gap === 0 ? "Tercapai" : "Tidak tercapai";
      const dtDetail = DOWNTIME_CAUSES
        .map((c) => [c, sum(input.downtime.filter((d) => d.processId === pid && d.day === r.day && d.cause === c), (d) => d.minutes)] as const)
        .filter(([, m]) => m > 0).map(([c, m]) => `${c} ${m} mnt`).join("; ");
      const why = b.gap === 0 ? [] : [
        b.actual === 0 ? "Tidak ada hasil produksi tercatat hari itu" : "",
        b.lostDowntime > 0 ? `Downtime ${b.dtMinutes} mnt (${dtDetail})` : "",
        b.lostQc > 0 ? `${b.lostQc} pcs tidak lolos QC` : "",
        b.upstream > 0 && prev ? `Pasokan dari ${prev} hari itu hanya ${r.actual[prev]} pcs` : "",
        b.unexplained > 0 && b.actual > 0 ? `${b.unexplained} pcs belum ada penjelasan, catat alasannya di Analisis Selisih` : "",
      ].filter(Boolean);
      return { ...b, day: r.day, dayName: dayName(r.day), status, dtDetail, explanation: why.join("; ") };
    }));
}
