import { Card } from "@/components/ui/card";
import type { ProgressStatus } from "@/domain/jadwal/progres";
import { addDays, diffDays, fmtDay, weekday } from "@/domain/jadwal/tanggal";
import { num } from "./format";

export interface GanttRow {
  id: string; title: string; subtitle: string;
  start: string | null; end: string | null; deadline: string | null;
  target: number; done: number; finishedOn: string | null; status: ProgressStatus;
}

const DAY_PX = 10;
const LABEL_PX = 272;

const TONE: Record<ProgressStatus, { track: string; fill: string; text: string }> = {
  "Belum waktunya": { track: "bg-primary/25", fill: "bg-primary", text: "text-muted-foreground" },
  "Dalam jadwal": { track: "bg-primary/25", fill: "bg-primary", text: "text-primary" },
  "Lewat jadwal": { track: "bg-destructive/25", fill: "bg-destructive", text: "text-destructive" },
  Selesai: { track: "bg-emerald-500/25", fill: "bg-emerald-600", text: "text-emerald-700 dark:text-emerald-400" },
  "Selesai terlambat": { track: "bg-amber-500/25", fill: "bg-amber-600", text: "text-amber-700 dark:text-amber-400" },
};
/** "Sen, 21 Des 2026" -> "21 Des" */
const short = (day: string) => fmtDay(day).replace(/^\S+,? /, "").replace(/ \d{4}$/, "");

/** Gantt per minggu: batang = rencana mulai sampai selesai, bagian terisi = porsi target yang sudah jadi. */
export function Gantt({ rows, today }: { rows: GanttRow[]; today: string }) {
  const dates = rows.flatMap((r) => [r.start, r.end, r.deadline]).filter((d): d is string => !!d);
  if (!dates.length) return null;
  const all = [...dates, today].sort();
  // Mulai dari hari Senin, berakhir di akhir minggu.
  const from = addDays(all[0]!, -((weekday(all[0]!) + 6) % 7));
  const weeks = Math.floor(diffDays(all.at(-1)!, from) / 7) + 1;
  const width = weeks * 7 * DAY_PX;
  const x = (day: string) => diffDays(day, from) * DAY_PX;
  const lines = {
    backgroundImage: "linear-gradient(to right, var(--border) 1px, transparent 1px)",
    backgroundSize: `${7 * DAY_PX}px 100%`,
  };

  return (
    <Card className="overflow-x-auto">
      <div style={{ width: LABEL_PX + width }}>
        <div className="flex border-b text-xs text-muted-foreground">
          <div className="sticky left-0 z-10 shrink-0 bg-card px-3 py-2 font-medium" style={{ width: LABEL_PX }}>PO (minggu mulai Senin)</div>
          {Array.from({ length: weeks }, (_, i) => addDays(from, i * 7)).map((monday) => (
            <div key={monday} className="shrink-0 border-l py-2 text-center" style={{ width: 7 * DAY_PX }}>{short(monday)}</div>
          ))}
        </div>
        {rows.map((r) => {
          const pct = r.target ? Math.min(100, Math.round((r.done / r.target) * 100)) : 0;
          const tone = TONE[r.status];
          const info = `${num(r.done)} dari ${num(r.target)} pcs jadi (${pct}%)`;
          return (
          <div key={r.id} className="flex border-b last:border-b-0">
            <div className="sticky left-0 z-10 shrink-0 border-r bg-card px-3 py-1.5" style={{ width: LABEL_PX }}>
              <p className="text-sm font-medium">
                {r.title}
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  {r.start ? short(r.start) : "?"} – {r.end ? short(r.end) : "di luar kalender"}
                </span>
              </p>
              <p className="truncate text-xs text-muted-foreground" title={r.subtitle}>{r.subtitle}</p>
              <p className="text-xs">
                {num(r.done)}/{num(r.target)} pcs ({pct}%) <span className={`font-medium ${tone.text}`}>· {r.status}{r.finishedOn ? ` ${short(r.finishedOn)}` : ""}</span>
              </p>
            </div>
            <div className="relative shrink-0" style={{ width, ...lines }}>
              <div className="absolute inset-y-0 w-0.5 bg-destructive" style={{ left: x(today) }} />
              {r.start && r.end ? (
                <div
                  role="img"
                  aria-label={`${r.title}: jadwal ${fmtDay(r.start)} sampai ${fmtDay(r.end)}, ${info}`}
                  title={`${r.title} · ${fmtDay(r.start)} – ${fmtDay(r.end)} · ${info}`}
                  className={`absolute top-1/2 h-4 -translate-y-1/2 overflow-hidden rounded ${tone.track}`}
                  style={{ left: x(r.start), width: (diffDays(r.end, r.start) + 1) * DAY_PX }}
                >
                  <div className={`h-full ${tone.fill}`} style={{ width: `${pct}%` }} />
                </div>
              ) : null}
              {r.deadline ? (
                <div
                  className="absolute top-1/2 size-2.5 -translate-y-1/2 rotate-45 border-2 border-foreground bg-card"
                  style={{ left: x(r.deadline) }}
                  title={`Deadline ${fmtDay(r.deadline)}`}
                />
              ) : null}
            </div>
          </div>
          );
        })}
      </div>
    </Card>
  );
}
