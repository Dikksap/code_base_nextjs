import { Suspense } from "react";
import { MapPinned } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { PageLoading } from "@/components/page-loading";
import { posisiBoard, type BoardRow } from "@/domain/laporan/papan";
import { jakartaDay } from "@/domain/jadwal/tanggal";
import { num } from "@/features/laporan/format";
import { loadSnapshotDb } from "@/features/mes/queries";

export const metadata = { title: "Papan Posisi — MES" };

export default function PapanPosisiPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PapanContent />
    </Suspense>
  );
}

const age = (since: Date, now: Date) => {
  const minutes = Math.max(0, Math.floor((now.getTime() - since.getTime()) / 60000));
  if (minutes < 60) return `${minutes} mnt`;
  return minutes < 1440 ? `${Math.floor(minutes / 60)} jam` : `${Math.floor(minutes / 1440)} hari`;
};
const cell = (v: number | null) => (v === null ? "-" : num(v));
const load = (r: BoardRow) => (r.waitingCheck ?? 0) + r.rework;

async function PapanContent() {
  const S = await loadSnapshotDb();
  const now = new Date();
  const rows = posisiBoard(S, jakartaDay(now));
  const worst = Math.max(...rows.map(load));

  return (
    <main className={pageContainerClass}>
      <PageHeader
        icon={MapPinned}
        title="Papan Posisi Batok"
        description={`Diperbarui ${now.toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta" })}. Menyegar sendiri tiap 10 detik.`}
      />
      <AutoRefresh seconds={10} />

      <ul className="space-y-2">
        <li className="hidden grid-cols-6 gap-2 px-3 text-xs font-medium text-muted-foreground md:grid">
          {["Divisi", "Menunggu diperiksa", "Siap dikerjakan", "Rework antre", "Terlama", "Scrap hari ini"].map((h) => <span key={h}>{h}</span>)}
        </li>
        {rows.map((r) => (
          <li key={r.pid} className={`rounded-xl border bg-card p-3 ${worst > 0 && load(r) === worst ? "border-amber-500 bg-amber-500/10" : ""}`}>
            <dl className="grid grid-cols-2 gap-2 text-sm md:grid-cols-6 md:items-center">
              <dt className="sr-only">Divisi</dt>
              <dd className="col-span-2 font-semibold md:col-span-1">{r.name}</dd>
              {([
                ["Menunggu diperiksa", cell(r.waitingCheck)],
                ["Siap dikerjakan", cell(r.ready)],
                ["Rework antre", num(r.rework)],
                ["Terlama", r.oldestAt ? age(r.oldestAt, now) : "-"],
                ["Scrap hari ini", num(r.scrapToday)],
              ] as const).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground md:sr-only">{label}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            {r.cards.length ? (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Rincian rework ({r.cards.length} kartu)</summary>
                <ul className="mt-2 space-y-1 text-sm">
                  {r.cards.map((c, i) => (
                    <li key={`${c.id}-${i}`} className="border-t pt-1">
                      <span className="font-semibold">{c.id}</span> · {c.origin} · ditolak {c.rejectStage} · penyebab {c.causeProc} · {c.handling} · <strong>{num(c.qty)} pcs</strong> · {age(c.since, now)}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </li>
        ))}
      </ul>
    </main>
  );
}
