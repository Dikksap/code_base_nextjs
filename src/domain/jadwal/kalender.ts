import { addDays, weekday } from "./tanggal";

/** Faktor hari: Senin-Jumat 1, Sabtu 0,5, Minggu dan hari libur 0. */
export function dayFactor(day: string, holidays: ReadonlySet<string>): number {
  if (holidays.has(day)) return 0;
  const w = weekday(day);
  return w === 0 ? 0 : w === 6 ? 0.5 : 1;
}

export interface CalendarDay { day: string; factor: number; cum: number }

export function buildCalendar(startDate: string, holidays: ReadonlySet<string>, length = 800): CalendarDay[] {
  const out: CalendarDay[] = [];
  let cum = 0;
  for (let i = 0; i < length; i++) {
    const day = addDays(startDate, i);
    const factor = dayFactor(day, holidays);
    cum += factor;
    out.push({ day, factor, cum });
  }
  return out;
}

/** Kumulatif s/d tanggal (inklusif); 0 sebelum tanggal mulai. */
export function cumAt(cal: CalendarDay[], day: string): number {
  if (!cal.length || day < cal[0]!.day) return 0;
  let c = 0;
  for (const d of cal) { if (d.day > day) break; c = d.cum; }
  return c;
}
