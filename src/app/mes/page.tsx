import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, Factory, LayoutDashboard } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { dashboard, DAILY_SERIES, realization } from "@/domain/laporan/dashboard";
import { STAGES } from "@/domain/jadwal/realisasi";
import { fmtDay } from "@/domain/jadwal/tanggal";
import { BarChart, LineChart } from "@/features/laporan/charts";
import { isDay, num, pct } from "@/features/laporan/format";
import { loadPlanning } from "@/features/laporan/queries";
import { FilterBar, Report } from "@/features/laporan/report";
import { selectClass } from "@/features/mes/form-ui";

export const metadata = { title: "Dashboard MES" };

type Params = Record<"dari" | "sampai" | "po" | "produk" | "varian" | "warna" | "tahap", string | undefined>;

const unique = (list: string[]) => [...new Set(list)].sort();

function Choice({ name, label, value, options }: { name: string; label: string; value?: string; options: string[] }) {
  return (
    <label className="space-y-1 text-sm font-medium">
      <span className="block">{label}</span>
      <select name={name} defaultValue={value ?? ""} className={`${selectClass} min-w-32`}>
        <option value="">(Semua)</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card className="p-4">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </Card>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="min-w-0 space-y-3 p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </Card>
  );
}

export default function MesDashboardPage({ searchParams }: { searchParams: Promise<Partial<Params>> }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <MesDashboardContent searchParams={searchParams} />
    </Suspense>
  );
}

async function MesDashboardContent({ searchParams }: { searchParams: Promise<Partial<Params>> }) {
  const [sp, p] = await Promise.all([searchParams, loadPlanning()]);
  const filter = {
    from: isDay(sp.dari), to: isDay(sp.sampai),
    po: sp.po || undefined, produk: sp.produk || undefined, varian: sp.varian || undefined, warna: sp.warna || undefined,
  };
  const d = dashboard(p.S, filter, p.downtime);
  const r = realization(p.S, p.capacity, p.settings.startDate, p.holidays, p.today);
  const products = p.S.pos.flatMap((po) => p.S.products.filter((x) => x.id === po.productId));
  const stage = STAGES.find((s) => s.name === sp.tahap)?.name ?? "Buffing";
  const curveDays = r.curve.map((c) => fmtDay(c.day).replace(/^\S+,? /, "").replace(/ \d{4}$/, ""));
  const k = d.kpi;

  return (
    <main className={pageContainerClass}>
      <PageHeader
        icon={LayoutDashboard}
        title="Dashboard Produksi"
        description={`Sama dengan tab DASHBOARD pada sheet. ${p.today === p.realToday ? "Hari ini" : "Simulasi: data sampai"} ${fmtDay(p.today)}.`}
        actions={
          <Button asChild size="sm">
            <Link href="/mes/input/buffing">
              <Factory />
              Input Produksi
            </Link>
          </Button>
        }
      />

      <FilterBar>
        <label className="space-y-1 text-sm font-medium">
          <span className="block">Dari</span>
          <Input type="date" name="dari" defaultValue={filter.from} />
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span className="block">Sampai</span>
          <Input type="date" name="sampai" defaultValue={filter.to} />
        </label>
        <Choice name="po" label="PO" value={filter.po} options={p.S.pos.map((x) => x.id)} />
        <Choice name="produk" label="Produk" value={filter.produk} options={unique(products.map((x) => x.name))} />
        <Choice name="varian" label="Varian" value={filter.varian} options={unique(products.map((x) => x.variant))} />
        <Choice name="warna" label="Warna" value={filter.warna} options={unique(products.map((x) => x.color))} />
        <input type="hidden" name="tahap" value={stage} />
      </FilterBar>

      {d.errors.length ? (
        <Alert variant="destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <AlertDescription>Data tidak konsisten: {d.errors.join("; ")}</AlertDescription>
        </Alert>
      ) : null}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Tile label="Total Target Produksi" value={num(k.target)} hint="unit (PO Released s/d Completed)" />
        <Tile label="Total Finished Goods" value={num(k.fg)} hint="lolos QC 2 (periode filter)" />
        <Tile label="Total WIP" value={num(k.wip)} hint="posisi saat ini (semua tahapan)" />
        <Tile label="Pencapaian Produksi" value={pct(k.achievement)} hint="FG / Target" />
        <Tile label="Kualitas Produksi" value={pct(k.quality)} hint="OK+Pass / (Input+Check)" />
        <Tile label="Total Downtime" value={`${num(k.downtime)} mnt`} hint={`${Math.floor(k.downtime / 60)} jam ${k.downtime % 60} menit`} />
        <Tile label="Total Rework" value={num(k.rework)} hint="dikerjakan ulang, lalu QC 1 lagi" />
        <Tile label="Total Scrap" value={num(k.scrap)} hint="dibuang, tidak kembali ke proses" />
        <Tile label="Scrap Belum Ditangani" value={num(k.scrapUnhandled)} hint="alasan/penanganan belum ditutup" />
        <Tile label="Rework Belum Selesai" value={num(k.reworkUnfinished)} hint="penanganan rework belum tuntas" />
        <Tile label="Rework Open" value={num(k.reworkOpen)} hint="menunggu kembali ke QC 1" />
        <Tile label="PO Aktif" value={num(k.activePo)} hint="sesuai filter" />
      </section>

      <Report
        title="Realisasi vs Target Produksi Harian"
        description="Semua PO, tidak mengikuti filter. Sesuai ≥ 100%, Mepet ≥ 90%, Tertinggal < 90% (kumulatif)."
        head={["Tahap", "Target hari ini", "Realisasi hari ini", "Capaian hari ini", "Target s/d hari ini", "Realisasi s/d hari ini", "Selisih", "Capaian kumulatif", "Status"]}
        rows={r.summary.map((s) => [
          s.stage === "QC 2" ? "QC 2 (menjadi FG)" : s.stage,
          s.dayTarget, s.dayActual, s.dayTarget ? pct(s.dayActual / s.dayTarget) : "-",
          s.cumTarget, s.cumActual, s.gap, s.cumTarget ? pct(s.cumActual / s.cumTarget) : "-", s.status,
        ])}
      />

      <section className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight">Kurva S Produksi</h2>
        <div className="grid gap-4 xl:grid-cols-2">
          <ChartCard title={`Target vs realisasi kumulatif: ${stage}`}>
            <FilterBar>
              {Object.entries(sp).map(([key, v]) => (key !== "tahap" && v ? <input key={key} type="hidden" name={key} value={v} /> : null))}
              <label className="space-y-1 text-sm font-medium">
                <span className="block">Tahap</span>
                <select name="tahap" defaultValue={stage} className={`${selectClass} min-w-40`}>
                  {STAGES.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
                </select>
              </label>
            </FilterBar>
            <LineChart
              labels={curveDays}
              series={[
                { label: "Target kumulatif", values: r.curve.map((c) => c.target[stage]), color: "var(--muted-foreground)", dashed: true },
                { label: "Realisasi kumulatif", values: r.curve.map((c) => c.actual?.[stage] ?? null), color: "var(--viz-1)" },
              ]}
            />
          </ChartCard>
          <ChartCard title="Realisasi kumulatif per tahap vs target total PO">
            <LineChart
              labels={curveDays}
              series={[
                ...STAGES.map((s) => ({ label: s.name, values: r.curve.map((c) => c.actual?.[s.name] ?? null) })),
                { label: "TARGET (total PO)", values: r.curve.map((c) => c.totalTarget), color: "var(--muted-foreground)", dashed: true },
              ]}
            />
          </ChartCard>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight">Grafik Produksi</h2>
        <div className="grid gap-4 xl:grid-cols-2">
          <ChartCard title="Output per tahapan: Input/Check vs OK/Pass">
            <BarChart
              labels={d.output.map((o) => o.stage)}
              series={[
                { label: "Input/Check", values: d.output.map((o) => o.input) },
                { label: "Output OK/Pass", values: d.output.map((o) => o.ok) },
              ]}
            />
          </ChartCard>
          <ChartCard title="Pencapaian target per PO">
            <BarChart
              labels={d.orders.map((o) => o.id)}
              series={[
                { label: "Target", values: d.orders.map((o) => o.target) },
                { label: "Finished Goods", values: d.orders.map((o) => o.fg) },
              ]}
            />
          </ChartCard>
          <ChartCard title="Kualitas (jumlah unit)">
            <BarChart
              labels={["OK / Pass", "Rework", "Scrap", "Scrap belum ditangani"]}
              series={[{ label: "Unit", values: [d.output.reduce((t, o) => t + o.ok, 0), k.rework, k.scrap, k.scrapUnhandled] }]}
            />
          </ChartCard>
          <ChartCard title="WIP per tahapan (saldo saat ini)">
            <BarChart labels={d.wip.map((w) => w.stage)} series={[{ label: "Unit", values: d.wip.map((w) => w.qty) }]} />
          </ChartCard>
          <div className="min-w-0 xl:col-span-2">
            <ChartCard title="Output harian per tahapan (14 hari terakhir pada filter)">
              <LineChart
                labels={d.daily.map((x) => fmtDay(x.day).replace(/^\S+,? /, "").replace(/ \d{4}$/, ""))}
                series={DAILY_SERIES.map((label, i) => ({ label, values: d.daily.map((x) => x.values[i]!) }))}
              />
            </ChartCard>
          </div>
        </div>
      </section>

      <Report
        title="Ringkasan Production Order Aktif"
        head={["PO", "Produk", "Varian", "Warna", "Target", "FG", "Pencapaian", "WIP", "Status PO", "Status WIP", "Deadline"]}
        rows={d.orders.map((o) => [
          o.id, o.product, o.variant, o.color, o.target, o.fg, pct(o.achievement), o.wip, o.status, o.wipStatus,
          p.plans[o.id]?.deadline ? fmtDay(p.plans[o.id]!.deadline!) : "-",
        ])}
        empty="Belum ada PO aktif."
      />
    </main>
  );
}
