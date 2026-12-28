/** Data harian per divisi dihitung dari transaksi; baris isian manual untuk tanggal & divisi yang sama menggantikannya. */
import { P } from "../config";
import { jakartaDay } from "../jadwal/tanggal";
import { poolOutput } from "../pool";
import type { DivisionKey } from "../jadwal/types";
import type { Snapshot } from "../types";
import { act, byId } from "../util";

export type DayType = "HARI_PENUH" | "SABTU" | "LAINNYA";
export interface DailyRow {
  day: string; division: string; dayType: DayType; processed: number; ok: number; note: string; auto: boolean;
}

const dayType = (day: string, holidays: ReadonlySet<string>): DayType => {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  if (weekday === 0 || holidays.has(day)) return "LAINNYA";
  return weekday === 6 ? "SABTU" : "HARI_PENUH";
};

export function autoDaily(S: Snapshot, solidDecals: ReadonlySet<string>, holidays: ReadonlySet<string>): DailyRow[] {
  const rows = new Map<string, DailyRow>();
  const add = (at: Date, division: DivisionKey, processed: number, ok: number) => {
    const day = jakartaDay(at);
    const id = `${day}|${division}`;
    const row = rows.get(id) ?? { day, division, dayType: dayType(day, holidays), processed: 0, ok: 0, note: "", auto: true };
    row.processed += processed;
    row.ok += ok;
    rows.set(id, row);
  };
  const decal = (solid: boolean): DivisionKey => (solid ? "DECAL_SOLID" : "DECAL_MOTIF");

  // Buffing, Basecoat, Decal: input stok bersama. Topcoat hanya mengikat stok ke PO, dihitung dari produksinya.
  for (const r of S.pool.filter(act)) {
    if (r.stage === "Buffing") add(r.timestamp, "BUFFING", r.qtyInput, 0);
    else if (r.stage === "Basecoat") add(r.timestamp, "BASECOAT", r.qtyInput, 0);
    else if (r.stage === "Decal") add(r.timestamp, decal(solidDecals.has(r.key)), r.qtyInput, 0);
  }
  // OK dihitung pada tanggal lolosnya.
  for (const o of poolOutput(S)) add(o.timestamp, o.stage === "Buffing" ? "BUFFING" : o.stage === "Basecoat" ? "BASECOAT" : decal(solidDecals.has(o.key)), 0, o.qty);
  const early: string[] = [P.BUFFING, P.BASECOAT, P.DECAL];
  for (const r of S.prod.filter(act)) {
    // Riwayat Buffing-Decal per PO hasil alokasi sudah dihitung dari stok bersama.
    if (early.includes(r.processId) && r.note.startsWith("Alokasi dari stok bersama")) continue;
    const division = r.processId === P.BUFFING ? "BUFFING"
      : r.processId === P.BASECOAT ? "BASECOAT"
      : r.processId === P.DECAL ? decal(byId(S.products, r.productId)?.variant === "Solid")
      : r.processId === P.TOPCOAT ? "TOPCOAT"
      : r.processId === P.ASSEMBLY ? "ASSEMBLY" : null;
    if (division) add(r.timestamp, division, r.qtyInput, r.qtyOk);
  }
  for (const q of S.qc.filter(act)) add(q.timestamp, q.stage === "QC 1" ? "QC1" : "QC2", q.qtyCheck, q.qtyPass);
  return [...rows.values()];
}

export function mergeDaily(manual: DailyRow[], auto: DailyRow[]): DailyRow[] {
  const typed = new Set(manual.map((r) => `${r.day}|${r.division}`));
  return [...manual, ...auto.filter((r) => !typed.has(`${r.day}|${r.division}`))]
    .sort((a, b) => b.day.localeCompare(a.day) || a.division.localeCompare(b.division));
}
