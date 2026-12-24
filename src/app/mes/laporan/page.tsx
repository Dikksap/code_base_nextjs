import { Suspense } from "react";
import Link from "next/link";
import { FileBarChart } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { addDays, fmtDay } from "@/domain/jadwal/tanggal";
import { METRIC_LABELS, byGroup, byPeriod, byStage, inRange, reworkByPo, type GroupRow } from "@/domain/laporan/produksi";
import { colorLabel } from "@/domain/rs";
import { act, byId, sum } from "@/domain/util";
import { BarChart } from "@/features/laporan/charts";
import { isDay, num, pct } from "@/features/laporan/format";
import { loadPlanning } from "@/features/laporan/queries";
import { FilterBar, Page, Report } from "@/features/laporan/report";
import { Field } from "@/features/mes/form-ui";

export const metadata = { title: "Laporan — MES" };

const TABS = { ringkasan: "Ringkasan", po: "Per PO", periode: "Per periode", produk: "Per produk", rework: "Rework & scrap" } as const;
const UNITS = { day: "Harian", week: "Mingguan", month: "Bulanan" } as const;
type Tab = keyof typeof TABS;
type Unit = keyof typeof UNITS;
type Params = Partial<Record<"dari" | "sampai" | "tab" | "satuan", string>>;

const table = (first: string, rows: GroupRow[], label: (s: string) => string = (s) => s) => ({
  head: [first, "Target", ...METRIC_LABELS],
  rows: rows.map((r) => [label(r.label), r.target ?? "-", ...r.values]),
});

const short = (day: string) => fmtDay(day).replace(/^\S+,? /, "").replace(/ \d{4}$/, "");
const periodLabel: Record<Unit, (k: string) => string> = {
  day: short,
  week: (k) => `${short(k)} – ${short(addDays(k, 6))}`,
  month: (k) => new Date(`${k}-01T00:00:00Z`).toLocaleDateString("id-ID", { timeZone: "UTC", month: "long", year: "numeric" }),
};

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

export default function LaporanPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <LaporanContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LaporanContent({ searchParams }: { searchParams: Promise<Params> }) {
  const q = await searchParams;
  const p = await loadPlanning();
  const { S } = p;
  const range = { from: isDay(q.dari), to: isDay(q.sampai) };
  const tab: Tab = q.tab && q.tab in TABS ? (q.tab as Tab) : "ringkasan";
  const unit: Unit = q.satuan && q.satuan in UNITS ? (q.satuan as Unit) : "week";

  const link = (change: Params) => {
    const all = { dari: range.from, sampai: range.to, tab, satuan: unit, ...change };
    return `/mes/laporan?${new URLSearchParams(Object.entries(all).filter((e): e is [string, string] => !!e[1]))}`;
  };
  const quick = [
    { text: "Semua waktu", dari: undefined, sampai: undefined },
    { text: "7 hari terakhir", dari: addDays(p.today, -6), sampai: p.today },
    { text: "30 hari terakhir", dari: addDays(p.today, -29), sampai: p.today },
  ];

  const orders = byGroup(S, "po", range);
  const target = sum(orders, (r) => r.target ?? 0);
  const column = (name: (typeof METRIC_LABELS)[number]) => sum(orders, (r) => r.values[METRIC_LABELS.indexOf(name)]!);
  const finished = column("Pass QC 2");
  const rs = S.rs.filter((r) => act(r) && inRange(r.timestamp, range));
  const scrap = sum(rs.filter((r) => r.kind === "Scrap"), (r) => r.qty);
  const minutes = sum(p.downtime.filter((d) => (!range.from || d.day >= range.from) && (!range.to || d.day <= range.to)), (d) => d.minutes);
  const tiles = [
    { label: "Target PO", value: num(target), hint: "tidak ikut filter tanggal" },
    { label: "Barang jadi", value: num(finished), hint: `lolos QC 2 · ${target ? pct(finished / target) : "-"} dari target` },
    { label: "Rework", value: num(column("Rework")), hint: "dikerjakan ulang" },
    { label: "Scrap", value: num(scrap), hint: "dibuang" },
    { label: "Downtime", value: `${num(Math.round(minutes / 60))} jam`, hint: `${num(minutes)} menit` },
  ];

  const stages = byStage(S, range);
  const periods = byPeriod(S, unit, range);
  const reasons = (kind: "Rework" | "Scrap") =>
    [...rs.filter((r) => r.kind === kind).reduce((m, r) => m.set(r.reason, (m.get(r.reason) ?? 0) + r.qty), new Map<string, number>())]
      .sort((a, b) => b[1] - a[1]);
  const metric = (r: GroupRow, name: (typeof METRIC_LABELS)[number]) => r.values[METRIC_LABELS.indexOf(name)]!;

  return (
    <Page>
      <PageHeader
        icon={FileBarChart}
        title="Laporan Produksi"
        description={range.from || range.to ? `Periode ${range.from ? fmtDay(range.from) : "awal"} – ${range.to ? fmtDay(range.to) : "sekarang"}.` : "Semua periode."}
      />

      <div className="space-y-2">
        <Pills label="Periode cepat" items={quick.map((x) => ({ href: link({ dari: x.dari, sampai: x.sampai }), text: x.text, on: range.from === x.dari && range.to === x.sampai }))} />
        <FilterBar>
          <Field label="Dari tanggal"><Input type="date" name="dari" defaultValue={range.from} /></Field>
          <Field label="Sampai tanggal"><Input type="date" name="sampai" defaultValue={range.to} /></Field>
          <input type="hidden" name="tab" value={tab} />
          <input type="hidden" name="satuan" value={unit} />
        </FilterBar>
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {tiles.map((t) => (
          <Card key={t.label} className="p-4">
            <p className="text-sm font-medium text-muted-foreground">{t.label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{t.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t.hint}</p>
          </Card>
        ))}
      </section>

      <Pills label="Jenis laporan" items={(Object.keys(TABS) as Tab[]).map((k) => ({ href: link({ tab: k }), text: TABS[k], on: k === tab }))} />

      {tab === "ringkasan" ? (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <ChartCard title="Hasil OK per tahap (pcs)">
              <BarChart labels={stages.slice(0, -1).map((s) => s.stage)} series={[{ label: "OK / Pass", values: stages.slice(0, -1).map((s) => s.ok) }]} />
            </ChartCard>
            <ChartCard title="Tertahan di tiap tahap sekarang (WIP)">
              <BarChart labels={stages.map((s) => s.stage)} series={[{ label: "WIP", values: stages.map((s) => s.wip) }]} />
            </ChartCard>
          </div>
          <Report
            title="Rincian per tahap" csv="laporan-per-tahapan" description="Saldo WIP adalah posisi saat ini."
            head={["Tahapan", "Input / Check", "Output OK / Pass", "Rework", "Scrap", "Saldo WIP"]}
            rows={stages.map((r) => [r.stage, r.input, r.ok, r.rework, r.scrap, r.wip])}
          />
        </>
      ) : null}

      {tab === "po" ? (
        <>
          <Card className="divide-y">
            {orders.map((r) => {
              const done = metric(r, "Pass QC 2");
              const share = r.target ? done / r.target : 0;
              const po = byId(S.pos, r.label);
              return (
                <div key={r.label} className="grid items-center gap-x-4 gap-y-1 p-3 sm:grid-cols-[minmax(12rem,1fr)_minmax(10rem,2fr)_9rem]">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{r.label}</p>
                    <p className="truncate text-xs text-muted-foreground">{po ? colorLabel(S, po.productId) : ""}</p>
                  </div>
                  <div className="h-2 rounded-full bg-muted" aria-hidden>
                    <div className="h-2 rounded-full bg-primary" style={{ width: `${Math.min(100, share * 100)}%` }} />
                  </div>
                  <p className="text-sm tabular-nums sm:text-right">{num(done)} / {num(r.target ?? 0)} <span className="text-muted-foreground">({pct(share)})</span></p>
                </div>
              );
            })}
          </Card>
          <Report title="Rincian semua tahap per PO" csv="laporan-per-po" {...table("PO", orders)} />
        </>
      ) : null}

      {tab === "periode" ? (
        <>
          <Pills label="Satuan waktu" items={(Object.keys(UNITS) as Unit[]).map((k) => ({ href: link({ satuan: k }), text: UNITS[k], on: k === unit }))} />
          <ChartCard title={`Barang jadi dan rework, ${UNITS[unit].toLowerCase()} (pcs)`}>
            <BarChart
              labels={periods.map((r) => periodLabel[unit](r.label))}
              series={[
                { label: "Barang jadi (QC 2)", values: periods.map((r) => metric(r, "Pass QC 2")) },
                { label: "Rework", values: periods.map((r) => metric(r, "Rework")) },
              ]}
            />
          </ChartCard>
          <Report
            title={unit === "day" ? "Harian (maks. 31 hari terakhir)" : unit === "week" ? "Mingguan (maks. 12 minggu, Senin-Minggu)" : "Bulanan (maks. 12 bulan)"}
            csv={`laporan-${UNITS[unit].toLowerCase()}`}
            {...table("Periode", periods, periodLabel[unit])}
          />
        </>
      ) : null}

      {tab === "produk" ? (
        <>
          <Report title="Per warna" csv="laporan-per-warna" {...table("Warna", byGroup(S, "color", range))} />
          <Report title="Per varian" csv="laporan-per-varian" {...table("Varian", byGroup(S, "variant", range))} />
          <Report title="Per produk" csv="laporan-per-produk" {...table("Produk", byGroup(S, "name", range))} />
        </>
      ) : null}

      {tab === "rework" ? (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            {(["Rework", "Scrap"] as const).map((kind) => {
              const rows = reasons(kind);
              return (
                <ChartCard key={kind} title={`Alasan ${kind.toLowerCase()} terbanyak (pcs)`}>
                  {rows.length ? (
                    <BarChart labels={rows.map((r) => r[0])} series={[{ label: kind, values: rows.map((r) => r[1]) }]} />
                  ) : (
                    <p className="text-sm text-muted-foreground">Tidak ada {kind.toLowerCase()} pada periode ini.</p>
                  )}
                </ChartCard>
              );
            })}
          </div>
          <Report
            title="Rework dan scrap per PO" csv="laporan-rework-per-po"
            head={["PO", "Rework (unit)", "Scrap (unit)", "Rework dipindah", "Rework kembali ke QC 1", "Rework Open"]}
            rows={reworkByPo(S, range).map((r) => [r.poId, r.rework, r.scrap, r.moved, r.returned, r.open])}
          />
        </>
      ) : null}
    </Page>
  );
}
