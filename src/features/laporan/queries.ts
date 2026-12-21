import "server-only";

import { computeCapacity } from "@/domain/jadwal/kapasitas";
import type { PoPlan } from "@/domain/jadwal/jadwal";
import { demand } from "@/domain/jadwal/realisasi";
import { jakartaDay } from "@/domain/jadwal/tanggal";
import { act } from "@/domain/util";
import { autoDaily, mergeDaily } from "@/domain/laporan/harian";
import { DEFAULT_SETTINGS, type CapacityForm, type DivisionInput, type DivisionKey, type ScheduleSettings } from "@/domain/jadwal/types";
import { db } from "@/lib/db";
import { loadSnapshot } from "@/features/mes/snapshot";

/** Tanggal kolom DATE (tengah malam UTC) menjadi "YYYY-MM-DD". */
const key = (d: Date) => d.toISOString().slice(0, 10);

/** Semua data yang dibutuhkan halaman jadwal & laporan, plus kapasitas yang sudah dihitung. */
export async function loadPlanning() {
  const [S, setting, divisionRows, formRow, holidayRows, downtimeRows, noteRows, dailyRows, poRows, colorRows] = await Promise.all([
    loadSnapshot(db),
    db.scheduleSetting.findUnique({ where: { id: 1 } }),
    db.divisionCapacity.findMany(),
    db.capacityFormSetting.findUnique({ where: { id: 1 } }),
    db.holiday.findMany({ orderBy: { date: "asc" } }),
    db.downtime.findMany({ orderBy: { at: "desc" } }),
    db.varianceNote.findMany({ orderBy: { date: "desc" } }),
    db.dailyCapacityLog.findMany({ orderBy: [{ date: "desc" }, { division: "asc" }] }),
    db.productionOrder.findMany({ select: { id: true, priority: true, deadline: true } }),
    db.color.findMany({ where: { variant: "Solid" }, select: { decalGroup: true } }),
  ]);
  const settings: ScheduleSettings = setting ? { ...setting, startDate: key(setting.startDate) } : DEFAULT_SETTINGS;
  const inputs = divisionRows.map((d): DivisionInput => ({ ...d, key: d.key as DivisionKey }));
  const form: CapacityForm = formRow ?? { useForm: false, effectiveHours: null, changeoverMinutes: null };
  const capacity = computeCapacity(settings, inputs, form);
  const holidays = new Set(holidayRows.map((h) => key(h.date)));
  const plans: Record<string, PoPlan> = Object.fromEntries(
    poRows.map((p) => [p.id, { priority: p.priority, deadline: p.deadline ? key(p.deadline) : null }]),
  );
  const realToday = jakartaDay(new Date());
  return {
    S, settings, form, capacity, holidays, plans,
    demand: demand(S, capacity),
    // Tahap pengembangan: bila ada transaksi bertanggal ke depan, laporan berjalan sampai tanggal itu (simulasi).
    today: [realToday, ...[S.pool, S.prod, S.mov, S.qc, S.fg].flatMap((rows) => rows.filter(act).map((r) => jakartaDay(r.timestamp)))].sort().at(-1)!,
    realToday,
    holidayList: holidayRows.map((h) => ({ date: key(h.date), name: h.name })),
    downtime: downtimeRows.map((d) => ({ ...d, day: jakartaDay(d.at) })),
    notes: noteRows.map((n) => ({ id: n.id, day: key(n.date), stage: n.stage, reason: n.reason })),
    daily: mergeDaily(
      dailyRows.map((d) => ({ day: key(d.date), division: d.division, dayType: d.dayType, processed: d.processed, ok: d.ok, note: d.note, auto: false })),
      autoDaily(S, new Set(colorRows.map((c) => c.decalGroup)), holidays),
    ),
  };
}

export type Planning = Awaited<ReturnType<typeof loadPlanning>>;

export const selisihInput = (p: Planning) => ({
  S: p.S, cap: p.capacity, startDate: p.settings.startDate, holidays: p.holidays, downtime: p.downtime, notes: p.notes,
});
