import { Suspense } from "react";
import { ChartColumnBig } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { reworkScrapReport, type Share } from "@/domain/laporan/rework";
import { isDay, num, pct } from "@/features/laporan/format";
import { loadPlanning } from "@/features/laporan/queries";
import { FilterBar, Page, Report } from "@/features/laporan/report";
import { Field, fmtDate } from "@/features/mes/form-ui";

export const metadata = { title: "Laporan Rework & Scrap — MES" };

function Pareto({ title, label, rows }: { title: string; label: string; rows: Share[] }) {
  return <Report title={title} head={[label, "Unit", "% dari total"]} rows={rows.map((r) => [r.label, r.units, pct(r.pct)])} />;
}

export default function LaporanReworkScrapPage({ searchParams }: { searchParams: Promise<{ dari?: string; sampai?: string }> }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <LaporanReworkScrapContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LaporanReworkScrapContent({ searchParams }: { searchParams: Promise<{ dari?: string; sampai?: string }> }) {
  const q = await searchParams;
  const { S } = await loadPlanning();
  const range = { from: isDay(q.dari), to: isDay(q.sampai) };
  const r = reworkScrapReport(S, range);
  const cards = [
    ["Total rework dicatat", r.totals.rework], ["Total scrap dicatat", r.totals.scrap],
    ["Rework belum selesai (sisa)", r.totals.reworkOpen], ["Scrap belum ditangani (sisa)", r.totals.scrapOpen],
  ] as const;
  return (
    <Page>
      <PageHeader icon={ChartColumnBig} title="Laporan Rework & Scrap" description="Dari catatan alasan dan cara penanganan. Kosongkan tanggal untuk semua riwayat." />
      <FilterBar>
        <Field label="Dari tanggal"><Input type="date" name="dari" defaultValue={range.from} /></Field>
        <Field label="Sampai tanggal"><Input type="date" name="sampai" defaultValue={range.to} /></Field>
      </FilterBar>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="text-2xl font-semibold tabular-nums">{num(value)}</p>
          </Card>
        ))}
      </div>
      <Report title="Per tahap" csv="rework-scrap-per-tahap" head={["Tahap", "Rework", "Scrap"]} rows={[...r.perStage.map((s) => [s.stage, s.rework, s.scrap]), ["TOTAL", r.totals.rework, r.totals.scrap]]} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Pareto title="Alasan rework" label="Alasan" rows={r.reworkReasons} />
        <Pareto title="Cara penanganan rework" label="Cara penanganan" rows={r.reworkHandling} />
        <Pareto title="Alasan scrap" label="Alasan" rows={r.scrapReasons} />
        <Pareto title="Rencana penanganan scrap" label="Rencana" rows={r.scrapHandling} />
      </div>
      <Report
        title="Item terbuka" csv="rework-scrap-terbuka"
        head={["Waktu", "Jenis", "Tahap", "PO", "Produk", "Sisa", "Alasan", "Cara penanganan", "Status"]}
        rows={r.open.map(({ row, left, status }) => [fmtDate(row.timestamp), row.kind, row.stage, row.poId || "-", row.productLabel || "-", left, row.reason, row.handling, status])}
        empty="Tidak ada item terbuka."
      />
    </Page>
  );
}
