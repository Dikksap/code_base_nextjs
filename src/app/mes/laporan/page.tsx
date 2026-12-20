import { FileBarChart } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Input } from "@/components/ui/input";
import { addDays, fmtDay } from "@/domain/jadwal/tanggal";
import { METRIC_LABELS, byGroup, byPeriod, byStage, reworkByPo, type GroupRow } from "@/domain/laporan/produksi";
import { loadPlanning } from "@/features/laporan/queries";
import { isDay } from "@/features/laporan/format";
import { FilterBar, Page, Report } from "@/features/laporan/report";
import { Field } from "@/features/mes/form-ui";

export const metadata = { title: "Laporan — MES" };

const table = (first: string, rows: GroupRow[], label: (s: string) => string = (s) => s) => ({
  head: [first, "Target", ...METRIC_LABELS],
  rows: rows.map((r) => [label(r.label), r.target ?? "-", ...r.values]),
});

export default async function LaporanPage({ searchParams }: { searchParams: Promise<{ dari?: string; sampai?: string }> }) {
  const q = await searchParams;
  const { S } = await loadPlanning();
  const range = { from: isDay(q.dari), to: isDay(q.sampai) };
  return (
    <Page>
      <PageHeader icon={FileBarChart} title="Laporan Produksi" description="Dihitung dari transaksi AKTIF. Kosongkan tanggal untuk semua periode. Target adalah target PO, tidak ikut difilter." />
      <FilterBar>
        <Field label="Dari tanggal"><Input type="date" name="dari" defaultValue={range.from} /></Field>
        <Field label="Sampai tanggal"><Input type="date" name="sampai" defaultValue={range.to} /></Field>
      </FilterBar>
      <Report title="1. Per Production Order" csv="laporan-per-po" {...table("PO", byGroup(S, "po", range))} />
      <Report title="2. Per produk" csv="laporan-per-produk" {...table("Produk", byGroup(S, "name", range))} />
      <Report title="3. Per varian" csv="laporan-per-varian" {...table("Varian", byGroup(S, "variant", range))} />
      <Report title="4. Per warna" csv="laporan-per-warna" {...table("Warna", byGroup(S, "color", range))} />
      <Report title="5. Harian (maks. 31 hari terakhir)" csv="laporan-harian" {...table("Tanggal", byPeriod(S, "day", range), fmtDay)} />
      <Report title="6. Mingguan (maks. 12 minggu, Senin-Minggu)" csv="laporan-mingguan" {...table("Minggu", byPeriod(S, "week", range), (k) => `${fmtDay(k)} – ${fmtDay(addDays(k, 6))}`)} />
      <Report title="7. Bulanan (maks. 12 bulan)" csv="laporan-bulanan" {...table("Bulan", byPeriod(S, "month", range), (k) => new Date(`${k}-01T00:00:00Z`).toLocaleDateString("id-ID", { timeZone: "UTC", month: "long", year: "numeric" }))} />
      <Report
        title="8. Per tahapan" csv="laporan-per-tahapan" description="Saldo WIP adalah posisi saat ini."
        head={["Tahapan", "Input / Check", "Output OK / Pass", "Rework", "Scrap", "Saldo WIP"]}
        rows={byStage(S, range).map((r) => [r.stage, r.input, r.ok, r.rework, r.scrap, r.wip])}
      />
      <Report
        title="9. Rework dan Scrap per PO" csv="laporan-rework-per-po"
        head={["PO", "Rework (kejadian)", "Scrap (kejadian)", "Rework dipindah", "Rework kembali ke QC 1", "Rework Open"]}
        rows={reworkByPo(S, range).map((r) => [r.poId, r.rework, r.scrap, r.moved, r.returned, r.open])}
      />
    </Page>
  );
}
