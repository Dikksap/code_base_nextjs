import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { pageContainerClass } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { posisiBoard, type BoardRow } from "@/domain/laporan/papan";
import { jakartaDay } from "@/domain/jadwal/tanggal";
import type { StageTarget } from "@/domain/stage";
import { num } from "@/features/laporan/format";
import { loadPlanning } from "@/features/laporan/queries";
import { stageTarget } from "@/features/mes/queries";
import { hasTab, type Division } from "./divisions";

/** Target hari ini sebagai batang: hal pertama yang ingin diketahui divisi. */
function Target({ name, target, checked }: { name: string; target: StageTarget; checked: boolean }) {
  const done = target.daily > 0 ? Math.min(100, Math.round((target.dailyActual / target.daily) * 100)) : 0;
  return (
    <Card className="space-y-2 p-4">
      <p className="text-sm font-medium text-muted-foreground">Target {name} hari ini</p>
      <p className="tabular-nums">
        <span className="text-4xl font-semibold tracking-tight">{num(target.dailyActual)}</span>
        <span className="text-lg text-muted-foreground"> dari {num(target.daily)} pcs</span>
      </p>
      <div role="progressbar" aria-label={`Target ${name}`} aria-valuenow={done} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${done}%` }} />
      </div>
      <p className="text-xs text-muted-foreground">
        {target.daily === 0 ? "Tidak ada target untuk hari ini." : `${done}% tercapai.`}
        {checked ? " Dihitung setelah lolos diperiksa divisi berikutnya." : ""}
      </p>
    </Card>
  );
}

function Work({ row, slug, title }: { row: BoardRow; slug: string; title: string }) {
  const items = [
    { label: "Menunggu diperiksa", value: row.waitingCheck, part: "periksa" as const },
    // QC tidak punya tab Input; yang siap dikerjakan Assembly diisi di tab Input.
    { label: "Siap dikerjakan", value: row.ready, part: "input" as const },
    { label: "Rework antre", value: row.rework, part: "rework" as const },
  ].filter((x): x is typeof x & { value: number } => x.value !== null && hasTab(slug, x.part));
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold">{title}</h2>
      <Card className="divide-y overflow-hidden">
        {items.map((x) => (
          <Link key={x.label} href={`/divisi/${slug}/${x.part}`} className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 hover:bg-accent">
            <span className="text-sm font-medium">{x.label}</span>
            <span className="flex items-center gap-2">
              <span className={x.value > 0 ? "text-2xl font-semibold tabular-nums" : "text-2xl tabular-nums text-muted-foreground"}>{num(x.value)}</span>
              <ChevronRight className="size-4 text-muted-foreground" />
            </span>
          </Link>
        ))}
      </Card>
      {row.scrapToday > 0 ? <p className="text-sm text-destructive">Scrap hari ini: {num(row.scrapToday)} pcs</p> : null}
    </section>
  );
}

export async function DivisionBeranda({ division }: { division: Division }) {
  const planning = await loadPlanning();
  const rows = posisiBoard(planning.S, jakartaDay(new Date())).filter((r) => division.pids.includes(r.pid));
  const single = rows.length === 1;

  return (
    <main className={pageContainerClass}>
      <AutoRefresh seconds={30} />
      {rows.map((row) => {
        const target = stageTarget(planning, row.pid);
        return (
          <div key={row.pid} className="space-y-4">
            {target ? <Target name={row.name} target={target} checked={["P01", "P02", "P03"].includes(row.pid)} /> : null}
            <Work row={row} slug={division.slug} title={single ? "Yang perlu dikerjakan" : `Yang perlu dikerjakan di ${row.name}`} />
          </div>
        );
      })}
    </main>
  );
}
