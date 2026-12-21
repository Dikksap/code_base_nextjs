import { Suspense } from "react";
import Link from "next/link";
import { CalendarRange } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageLoading } from "@/components/page-loading";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { buildSchedule, type ScheduleRow } from "@/domain/jadwal/jadwal";
import { poProgress } from "@/domain/jadwal/progres";
import { diffDays, fmtDay } from "@/domain/jadwal/tanggal";
import { byId } from "@/domain/util";
import { ActionForm } from "@/features/laporan/action-form";
import { savePoPlanAction } from "@/features/laporan/actions";
import { Gantt } from "@/features/laporan/gantt";
import { num } from "@/features/laporan/format";
import { loadPlanning } from "@/features/laporan/queries";
import { Page, Report } from "@/features/laporan/report";

export const metadata = { title: "Jadwal Produksi — MES" };

const day = (d: string | null) => (d ? fmtDay(d) : "di luar kalender");

const STATUS: Record<ScheduleRow["status"], string> = {
  Aman: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  Mepet: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  Terlambat: "bg-destructive/15 text-destructive",
  "Tanpa deadline": "bg-muted text-muted-foreground",
};

export default function JadwalPage({ searchParams }: { searchParams: Promise<{ tampilan?: string }> }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <JadwalContent searchParams={searchParams} />
    </Suspense>
  );
}

async function JadwalContent({ searchParams }: { searchParams: Promise<{ tampilan?: string }> }) {
  const list = (await searchParams).tampilan === "daftar";
  const p = await loadPlanning();
  const rows = buildSchedule(p.S, p.capacity, p.settings, p.holidays, p.plans);
  const progress = poProgress(p.S, p.capacity, p.settings, p.holidays, p.plans, p.today);
  const header = (
    <PageHeader
      icon={CalendarRange}
      title="Jadwal Produksi"
      description="Kapan tiap PO mulai dikerjakan dan perkiraan selesainya. Dikerjakan bergiliran dari nomor urut 1."
    />
  );
  if (!progress.length) {
    return (
      <Page>
        {header}
        <EmptyState icon={CalendarRange} title="Belum ada yang dijadwalkan" description="Buat dan release PO di menu Master." />
      </Page>
    );
  }

  const starts = rows.flatMap((r) => r.startDate ?? []).sort();
  const ends = rows.flatMap((r) => r.endDate ?? []).sort();
  const first = starts[0];
  // Bila ada PO di luar kalender, tanggal selesai keseluruhan belum bisa dipastikan.
  const last = ends.length === rows.length ? ends.at(-1) : undefined;
  const span = first && ends.length ? Math.max(1, diffDays(ends.at(-1)!, first)) : 1;
  const late = rows.filter((r) => r.status === "Terlambat").length;
  const finished = progress.flatMap((r) => r.finishedOn ?? []).sort();
  const allDone = finished.length === progress.length;
  const tiles = [
    { label: "Mulai produksi", value: day(progress.flatMap((r) => r.start ?? []).sort()[0] ?? null), hint: "PO urutan pertama" },
    allDone
      ? { label: "Selesai semua", value: fmtDay(finished.at(-1)!), hint: `${progress.length} PO selesai` }
      : { label: "Estimasi selesai semua", value: day(last ?? null), hint: first && last ? `${diffDays(last, first) + 1} hari kalender` : "sebagian di luar kalender" },
    { label: "Dijadwalkan", value: `${rows.length} PO`, hint: `${num(rows.reduce((t, r) => t + r.remaining, 0))} pcs belum jadi` },
    { label: "Terlambat", value: `${late} PO`, hint: rows.every((r) => !r.deadline) ? "belum ada deadline diisi" : "dibanding deadline" },
  ];
  const product = (poId: string) => {
    const po = byId(p.S.pos, poId);
    const item = po && byId(p.S.products, po.productId);
    return item ? `${item.variant} ${item.color}` : poId;
  };

  return (
    <Page>
      {header}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label} className="p-4">
            <p className="text-sm font-medium text-muted-foreground">{t.label}</p>
            <p className="mt-1 text-xl font-semibold tracking-tight">{t.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t.hint}</p>
          </Card>
        ))}
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight">Jadwal per PO</h2>
          <nav aria-label="Tampilan jadwal" className="flex gap-1 rounded-lg border bg-card p-1 text-sm font-medium">
            {[{ href: "/mes/jadwal", label: "Gantt", on: !list }, { href: "/mes/jadwal?tampilan=daftar", label: "Daftar", on: list }].map((t) => (
              <Link key={t.label} href={t.href} aria-current={t.on ? "page" : undefined} className={`rounded-md px-3 py-1 ${t.on ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent"}`}>
                {t.label}
              </Link>
            ))}
          </nav>
        </div>
        <p className="text-sm">
          Realisasi: <strong>{num(progress.reduce((t, r) => t + Math.min(r.done, r.target), 0))}</strong> dari {num(progress.reduce((t, r) => t + r.target, 0))} pcs sudah jadi ·{" "}
          {progress.filter((r) => r.finishedOn).length} PO selesai · {progress.filter((r) => r.status === "Lewat jadwal").length} PO lewat jadwal
        </p>
        {list ? (
        <Card className="divide-y">
          {rows.map((r) => {
            const left = first && r.startDate ? (diffDays(r.startDate, first) / span) * 100 : 0;
            const width = r.startDate && r.endDate ? Math.max(1.5, (diffDays(r.endDate, r.startDate) / span) * 100) : 0;
            return (
              <div key={r.poId} className="grid items-center gap-x-4 gap-y-2 p-3 md:grid-cols-[minmax(12rem,1fr)_9rem_9rem_minmax(8rem,1fr)]">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{r.order}. {r.poId} <span className="font-normal text-muted-foreground">· {num(r.remaining)} pcs</span></p>
                  <p className="truncate text-sm text-muted-foreground">{product(r.poId)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Mulai</p>
                  <p className="text-sm font-medium">{day(r.startDate)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Estimasi selesai</p>
                  <p className="text-sm font-semibold">{day(r.endDate)}</p>
                </div>
                <div className="space-y-1">
                  <div className="relative h-2 rounded-full bg-muted" aria-hidden>
                    <div className="absolute h-2 rounded-full bg-primary" style={{ left: `${Math.min(left, 100 - width)}%`, width: `${width}%` }} />
                  </div>
                  {r.deadline ? (
                    <p className="text-xs text-muted-foreground">
                      <span className={`mr-1.5 rounded px-1.5 py-0.5 font-medium ${STATUS[r.status]}`}>{r.status}</span>
                      deadline {fmtDay(r.deadline)}
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </Card>
        ) : (
          <>
            <Gantt
              today={p.today}
              rows={progress.map((r) => ({ ...r, id: r.poId, title: r.poId, subtitle: product(r.poId) }))}
            />
            <p className="text-xs text-muted-foreground">Batang = rencana mulai sampai selesai untuk target penuh. Bagian pekat = porsi yang sudah jadi (lolos QC 2). Merah = lewat jadwal, hijau = selesai, kuning = selesai terlambat. Garis merah tegak = hari ini. Belah ketupat = deadline.</p>
          </>
        )}
      </section>

      <details className="rounded-xl border bg-card p-4">
        <summary className="cursor-pointer text-sm font-semibold">Atur prioritas dan deadline</summary>
        <p className="mt-2 text-sm text-muted-foreground">Angka prioritas lebih kecil dikerjakan lebih dulu.</p>
        <ul className="mt-2 divide-y">
          {rows.map((r) => (
            <li key={r.poId} className="py-3">
              <ActionForm action={savePoPlanAction} submit="Simpan" variant="outline" className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="poId" value={r.poId} />
                <span className="min-w-64 flex-1 text-sm">{r.poId} — {product(r.poId)}</span>
                <Input type="number" min="0" step="1" name="priority" defaultValue={r.priority ?? ""} aria-label={`Prioritas ${r.poId}`} placeholder="Prioritas" className="w-28" />
                <Input type="date" name="deadline" defaultValue={r.deadline ?? ""} aria-label={`Deadline ${r.poId}`} className="w-44" />
              </ActionForm>
            </li>
          ))}
        </ul>
      </details>

      <details className="rounded-xl border bg-card p-4">
        <summary className="cursor-pointer text-sm font-semibold">Rincian perhitungan (bisa diunduh CSV)</summary>
        <div className="mt-3">
          <Report
            csv="jadwal-produksi"
            head={["Urutan", "PO", "Produk", "Sisa target", "Perlu diproses", "Bottleneck", "Ganti warna (hari)", "Mulai (hari ke-)", "Selesai proses (hari ke-)", "Tanggal mulai", "Selesai proses utama", "Selesai total", "Deadline", "Sisa waktu (hari)", "Status", "Prioritas"]}
            rows={rows.map((r) => [
              r.order, r.poId, r.product, r.remaining, r.toProcess, `${r.bottleneck} (${Math.round(r.bottleneckCap)} pcs/hari)`,
              r.changeover, r.startAt, r.endAt, day(r.startDate), day(r.endMainDate), day(r.endDate),
              r.deadline ? fmtDay(r.deadline) : "-", r.slackDays ?? "-", r.status, r.priority ?? "-",
            ])}
          />
        </div>
      </details>
    </Page>
  );
}
