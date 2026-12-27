import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { pageContainerClass } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { hasilDivisi, hasilPerHari, type HasilDay } from "@/domain/laporan/divisi";
import { dayName, fmtDay, jakartaDay } from "@/domain/jadwal/tanggal";
import { num } from "@/features/laporan/format";
import { loadSnapshotDb } from "@/features/mes/queries";
import type { Division } from "./divisions";

const time = (at: Date) => at.toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });

function Totals({ day }: { day: Pick<HasilDay, "ok" | "rework" | "scrap"> }) {
  return (
    <Card className="grid grid-cols-3 divide-x text-center">
      {([["OK", day.ok], ["Rework", day.rework], ["Scrap", day.scrap]] as const).map(([label, value]) => (
        <div key={label} className="p-3">
          <p className="text-2xl font-semibold tabular-nums">{num(value)}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      ))}
    </Card>
  );
}

export async function DivisionHasil({ division }: { division: Division }) {
  const S = await loadSnapshotDb();
  const today = jakartaDay(new Date());
  const days = hasilPerHari(hasilDivisi(S, division.pids), today);
  const operators = new Map(S.operators.map((o) => [o.id, o.name ?? o.id]));
  const todayTotal = days.find((d) => d.day === today) ?? { ok: 0, rework: 0, scrap: 0 };

  return (
    <main className={pageContainerClass}>
      <section className="space-y-2">
        <h1 className="text-base font-semibold">Hasil hari ini</h1>
        <Totals day={todayTotal} />
      </section>

      {days.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title="Belum ada hasil dalam 7 hari" description="Hasil yang disimpan dari tab Input Produksi muncul di sini.">
          <Button asChild>
            <Link href={`/divisi/${division.slug}/input`}>Input Produksi</Link>
          </Button>
        </EmptyState>
      ) : (
        days.map((day) => (
          <section key={day.day} className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h2 className="text-sm font-semibold">{day.day === today ? "Hari ini" : `${dayName(day.day)}, ${fmtDay(day.day)}`}</h2>
              <p className="text-xs text-muted-foreground tabular-nums">
                OK {num(day.ok)}, rework {num(day.rework)}, scrap {num(day.scrap)}
              </p>
            </div>
            <Card className="divide-y">
              {day.rows.map((r) => (
                <div key={r.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium break-words">{r.what}</p>
                    <p className="text-xs text-muted-foreground">
                      {time(r.at)}, {operators.get(r.operatorId) ?? r.operatorId}
                    </p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="text-base font-semibold">{num(r.ok)} OK</p>
                    {r.rework > 0 ? <p className="text-xs text-muted-foreground">{num(r.rework)} rework</p> : null}
                    {r.scrap > 0 ? <p className="text-xs text-destructive">{num(r.scrap)} scrap</p> : null}
                  </div>
                </div>
              ))}
            </Card>
          </section>
        ))
      )}
    </main>
  );
}
