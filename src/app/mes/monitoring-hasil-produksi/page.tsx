import { Suspense } from "react";
import Link from "next/link";
import { Activity, Factory } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { addDays, fmtDay } from "@/domain/jadwal/tanggal";
import {
  monitoringDaily,
  monitoringOrders,
  monitoringRecent,
  monitoringStages,
  monitoringTotals,
} from "@/domain/laporan/monitoring";
import { BarChart, LineChart } from "@/features/laporan/charts";
import { isDay, num, pct, stamp } from "@/features/laporan/format";
import { loadPlanning } from "@/features/laporan/queries";
import { FilterBar, Page, Report } from "@/features/laporan/report";
import { Field, selectClass } from "@/features/mes/form-ui";

export const metadata = { title: "Monitoring Hasil Produksi — MES" };

type Params = Partial<Record<"dari" | "sampai" | "po", string>>;

const short = (day: string) => fmtDay(day).replace(/^\S+,? /, "").replace(/ \d{4}$/, "");

function Pills({ items, label }: { label: string; items: { href: string; text: string; on: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex w-fit max-w-full flex-wrap gap-1 rounded-lg border bg-card p-1 text-sm font-medium">
      {items.map((i) => (
        <Link key={i.text} href={i.href} aria-current={i.on ? "page" : undefined} className={`rounded-md px-3 py-1 ${i.on ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent"}`}>
          {i.text}
        </Link>
      ))}
    </nav>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="min-w-0 space-y-3 p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </Card>
  );
}

export default function MonitoringHasilProduksiPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <MonitoringContent searchParams={searchParams} />
    </Suspense>
  );
}

async function MonitoringContent({ searchParams }: { searchParams: Promise<Params> }) {
  const [q, p] = await Promise.all([searchParams, loadPlanning()]);
  const { S } = p;
  // Tanpa parameter tanggal: tampilkan 30 hari terakhir. Dari/sampai kosong (ada di URL) berarti semua waktu.
  const explicit = q.dari !== undefined || q.sampai !== undefined;
  const range = explicit
    ? { from: isDay(q.dari), to: isDay(q.sampai) }
    : { from: addDays(p.today, -29), to: p.today };
  const po = q.po && S.pos.some((x) => x.id === q.po) ? q.po : undefined;
  const filter = { ...range, po };

  const stages = monitoringStages(S, filter);
  const totals = monitoringTotals(S, filter, stages);
  const daily = monitoringDaily(S, filter);
  const orders = monitoringOrders(S, filter);
  const recent = monitoringRecent(S, filter);

  const link = (change: Partial<Record<"dari" | "sampai" | "po", string>>) => {
    const all = { dari: range.from ?? "", sampai: range.to ?? "", po: po ?? "", ...change };
    return `/mes/monitoring-hasil-produksi?${new URLSearchParams(all).toString()}`;
  };
  const quick = [
    { text: "Hari ini", from: p.today, to: p.today },
    { text: "7 hari terakhir", from: addDays(p.today, -6), to: p.today },
    { text: "30 hari terakhir", from: addDays(p.today, -29), to: p.today },
    { text: "Semua waktu", from: undefined, to: undefined },
  ];
  const chartDays = daily.slice(-31);

  const kpis = [
    { label: "Input / Check", value: num(totals.input), hint: "total semua tahap pada periode" },
    { label: "Output OK / Pass", value: num(totals.ok), hint: "total semua tahap pada periode" },
    { label: "Yield Proses", value: totals.input ? pct(totals.yield) : "-", hint: "OK/Pass ÷ Input/Check" },
    { label: "Rework", value: num(totals.rework), hint: "unit dikerjakan ulang" },
    { label: "Scrap", value: num(totals.scrap), hint: "unit dibuang" },
    { label: "Finished Goods", value: num(totals.fg), hint: "lot FG pada periode" },
  ];

  return (
    <Page>
      <PageHeader
        icon={Activity}
        title="Monitoring Hasil Produksi"
        description={`Hasil produksi ${range.from || range.to ? `periode ${range.from ? fmtDay(range.from) : "awal"} – ${range.to ? fmtDay(range.to) : "sekarang"}` : "semua periode"}${po ? ` · PO ${po}` : ""}. ${p.today === p.realToday ? "Hari ini" : "Simulasi: data sampai"} ${fmtDay(p.today)}.`}
        actions={
          <Button asChild size="sm">
            <Link href="/mes/input/buffing">
              <Factory />
              Input Produksi
            </Link>
          </Button>
        }
      />

      <div className="space-y-2">
        <Pills
          label="Periode cepat"
          items={quick.map((x) => ({
            href: link({ dari: x.from ?? "", sampai: x.to ?? "" }),
            text: x.text,
            on: range.from === x.from && range.to === x.to,
          }))}
        />
        <FilterBar>
          <Field label="Dari tanggal"><Input type="date" name="dari" defaultValue={range.from} /></Field>
          <Field label="Sampai tanggal"><Input type="date" name="sampai" defaultValue={range.to} /></Field>
          <label className="block space-y-1.5">
            <span className="block text-sm font-medium leading-none">PO</span>
            <select name="po" defaultValue={po ?? ""} className={`${selectClass} min-w-44`}>
              <option value="">(Semua PO)</option>
              {S.pos.map((x) => <option key={x.id} value={x.id}>{x.id}</option>)}
            </select>
          </label>
        </FilterBar>
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {kpis.map((t) => (
          <Card key={t.label} className="p-4">
            <p className="text-sm font-medium text-muted-foreground">{t.label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{t.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t.hint}</p>
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight">Grafik Hasil Produksi</h2>
        <div className="grid gap-4 xl:grid-cols-2">
          <ChartCard title="Output OK/Pass per tahap (pcs)">
            <BarChart labels={stages.map((s) => s.stage)} series={[{ label: "OK/Pass", values: stages.map((s) => s.ok) }]} />
          </ChartCard>
          <ChartCard title={`Tren hasil produksi harian${daily.length > 31 ? " (31 hari terakhir)" : ""}`}>
            {chartDays.length ? (
              <LineChart
                labels={chartDays.map((d) => short(d.day))}
                series={[
                  { label: "Total OK/Pass", values: chartDays.map((d) => d.ok) },
                  { label: "Finished Goods", values: chartDays.map((d) => d.fg) },
                ]}
              />
            ) : (
              <p className="text-sm text-muted-foreground">Tidak ada hasil produksi pada periode ini.</p>
            )}
          </ChartCard>
          <ChartCard title="Input/Check vs Output OK/Pass per tahap">
            <BarChart
              labels={stages.map((s) => s.stage)}
              series={[
                { label: "Input/Check", values: stages.map((s) => s.input) },
                { label: "OK/Pass", values: stages.map((s) => s.ok) },
              ]}
            />
          </ChartCard>
          <ChartCard title="Rework dan scrap per tahap (pcs)">
            <BarChart
              labels={stages.map((s) => s.stage)}
              series={[
                { label: "Rework", values: stages.map((s) => s.rework) },
                { label: "Scrap", values: stages.map((s) => s.scrap) },
              ]}
            />
          </ChartCard>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold tracking-tight">Progres Finished Goods per PO</h2>
        {orders.length ? (
          <Card className="divide-y">
            {orders.map((o) => (
              <div key={o.poId} className="grid items-center gap-x-4 gap-y-1 p-3 sm:grid-cols-[minmax(12rem,1fr)_minmax(10rem,2fr)_11rem]">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{o.poId}</p>
                  <p className="truncate text-xs text-muted-foreground">{o.product} · {o.status}</p>
                </div>
                <div className="h-2 rounded-full bg-muted" aria-hidden>
                  <div className="h-2 rounded-full bg-primary" style={{ width: `${Math.min(100, o.achievement * 100)}%` }} />
                </div>
                <p className="text-sm tabular-nums sm:text-right">
                  {num(o.fgTotal)} / {num(o.target)} <span className="text-muted-foreground">({pct(o.achievement)})</span>
                </p>
              </div>
            ))}
          </Card>
        ) : (
          <p className="text-sm text-muted-foreground">Belum ada PO aktif pada filter ini.</p>
        )}
      </section>

      <Report
        title="Ringkasan hasil per tahap"
        description="Saldo WIP adalah posisi saat ini; angka hasil lain mengikuti periode dan filter. Buffing/Basecoat/Decal dari stok bersama."
        csv="monitoring-hasil-tahap"
        head={["Tahap", "Input / Check", "Output OK / Pass", "Rework", "Scrap", "Yield", "Saldo WIP"]}
        rows={stages.map((s) => [s.stage, s.input, s.ok, s.rework, s.scrap, s.input ? pct(s.yield) : "-", s.wip])}
      />

      <Report
        title="Hasil produksi per PO"
        description="FG total dan capaian memakai seluruh periode; kolom periode mengikuti filter tanggal."
        csv="monitoring-hasil-po"
        head={["PO", "Produk", "Target", "FG total", "Capaian", "FG periode", "Rework periode", "Scrap periode", "WIP", "Status"]}
        rows={orders.map((o) => [o.poId, o.product, o.target, o.fgTotal, pct(o.achievement), o.fgPeriod, o.reworkPeriod, o.scrapPeriod, o.wip, o.status])}
        empty="Belum ada PO."
      />

      <Report
        title="Hasil produksi harian"
        csv="monitoring-hasil-harian"
        head={["Tanggal", "Input / Check", "Output OK / Pass", "Rework", "Scrap", "Yield", "Finished Goods"]}
        rows={[...daily].reverse().map((d) => [fmtDay(d.day), d.input, d.ok, d.rework, d.scrap, d.input ? pct(d.ok / d.input) : "-", d.fg])}
        empty="Tidak ada hasil produksi pada periode ini."
      />

      <Report
        title="Transaksi hasil produksi terbaru"
        description="Maksimal 100 transaksi terakhir pada periode dan filter; rincian kualitas per tahap ada di tabel di atas."
        head={["Waktu", "Jenis", "No.", "PO", "Produk", "Tahap", "Input / Check", "OK / Pass", "Rework", "Scrap", "Operator", "Catatan"]}
        rows={recent.map((e) => [
          stamp(e.at), e.kind, e.id, e.poId || "-", e.product || "-", e.stage,
          e.input ?? "-", e.ok ?? "-", e.rework ?? "-", e.scrap ?? "-", e.operator, e.note || "-",
        ])}
        empty="Belum ada transaksi pada periode ini."
      />
    </Page>
  );
}
