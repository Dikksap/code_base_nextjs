import { Suspense } from "react";
import { History } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader } from "@/components/page-header";
import { Input } from "@/components/ui/input";
import { STAGES } from "@/domain/jadwal/realisasi";
import { fmtDay } from "@/domain/jadwal/tanggal";
import { riwayatSelisih } from "@/domain/laporan/selisih";
import { isDay, pct } from "@/features/laporan/format";
import { loadPlanning, selisihInput } from "@/features/laporan/queries";
import { FilterBar, Page, Report } from "@/features/laporan/report";
import { Field, selectClass } from "@/features/mes/form-ui";

export const metadata = { title: "Riwayat Selisih — MES" };

const STATUSES = ["Tercapai", "Tidak tercapai", "Tanpa target"];

export default function RiwayatSelisihPage({ searchParams }: { searchParams: Promise<{ sampai?: string; status?: string; tahap?: string }> }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <RiwayatSelisihContent searchParams={searchParams} />
    </Suspense>
  );
}

async function RiwayatSelisihContent({ searchParams }: { searchParams: Promise<{ sampai?: string; status?: string; tahap?: string }> }) {
  const q = await searchParams;
  const p = await loadPlanning();
  const until = isDay(q.sampai) ?? p.today;
  const rows = riwayatSelisih(selisihInput(p), until, p.demand.decalCap).filter(
    (r) => (!q.status || r.status === q.status) && (!q.tahap || r.stage === q.tahap),
  );
  return (
    <Page>
      <PageHeader icon={History} title="Riwayat Selisih Harian" description="Satu baris per tanggal per tahap, terbaru di atas." />
      <FilterBar>
        <Field label="Sampai tanggal"><Input type="date" name="sampai" defaultValue={until} /></Field>
        <Field label="Status">
          <select name="status" defaultValue={q.status ?? ""} className={selectClass}>
            <option value="">Semua</option>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Tahap">
          <select name="tahap" defaultValue={q.tahap ?? ""} className={selectClass}>
            <option value="">Semua</option>
            {STAGES.map((s) => <option key={s.name}>{s.name}</option>)}
          </select>
        </Field>
      </FilterBar>
      <Report
        csv="riwayat-selisih"
        title={`${rows.length} baris`}
        head={["Tanggal", "Hari", "Tahap", "Target", "Realisasi", "Kurang", "Status", "Pencapaian", "Downtime (menit)", "Rincian downtime", "Hilang: downtime", "Hilang: tidak lolos QC", "Akibat tahap sebelumnya", "Belum terjelaskan", "Penjelasan otomatis", "Alasan yang dicatat"]}
        rows={rows.map((r) => [
          fmtDay(r.day), r.dayName, r.stage, r.target, r.actual, r.gap, r.status, r.target ? pct(r.actual / r.target) : "-",
          r.dtMinutes, r.dtDetail || "-", r.lostDowntime, r.lostQc, r.upstream, r.unexplained, r.explanation || "-", r.notes,
        ])}
      />
    </Page>
  );
}
