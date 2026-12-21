import "server-only";

import { buildSchedule } from "@/domain/jadwal/jadwal";
import type { Rank } from "@/domain/stage";
import { loadPlanning } from "@/features/laporan/queries";

/** Peringkat PO sama dengan halaman Jadwal: prioritas atasan, lalu yang paling cepat selesai. */
export async function scheduleRank(): Promise<Rank> {
  const p = await loadPlanning();
  const rows = buildSchedule(p.S, p.capacity, p.settings, p.holidays, p.plans);
  return Object.fromEntries(rows.map((r) => [r.poId, r.order]));
}
