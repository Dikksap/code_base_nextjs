import { SearchCheck } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Input } from "@/components/ui/input";
import { STAGES } from "@/domain/jadwal/realisasi";
import { fmtDay } from "@/domain/jadwal/tanggal";
import { analyzeSelisih } from "@/domain/laporan/selisih";
import { ActionForm } from "@/features/laporan/action-form";
import { addVarianceNoteAction } from "@/features/laporan/actions";
import { isDay, pct } from "@/features/laporan/format";
import { loadPlanning, selisihInput } from "@/features/laporan/queries";
import { FilterBar, Page, Report } from "@/features/laporan/report";
import { Field, formCardClass, selectClass } from "@/features/mes/form-ui";

export const metadata = { title: "Analisis Selisih — MES" };

export default async function SelisihPage({ searchParams }: { searchParams: Promise<{ dari?: string; sampai?: string }> }) {
  const q = await searchParams;
  const p = await loadPlanning();
  const from = isDay(q.dari) ?? p.settings.startDate;
  const to = isDay(q.sampai) ?? p.today;
  const a = analyzeSelisih(selisihInput(p), from, to, p.demand.decalCap);
  return (
    <Page>
      <PageHeader icon={SearchCheck} title="Analisis Selisih Target" description="Kenapa realisasi di bawah target: downtime, tidak lolos QC, efek dari tahap sebelumnya, dan sisa yang belum terjelaskan." />
      <FilterBar>
        <Field label="Dari tanggal"><Input type="date" name="dari" defaultValue={from} /></Field>
        <Field label="Sampai tanggal"><Input type="date" name="sampai" defaultValue={to} /></Field>
      </FilterBar>
      <Report
        csv="selisih-per-tahap"
        title="A. Selisih per tahap dan penyebabnya"
        head={["Tahap", "Target", "Realisasi", "Selisih (kurang)", "Downtime (menit)", "Hilang: downtime", "Hilang: tidak lolos QC", "Akibat tahap sebelumnya", "Belum terjelaskan", "Penyebab downtime terbesar", "Alasan yang dicatat"]}
        rows={[
          ...a.stages.map((s) => [s.stage, s.target, s.actual, s.gap, s.dtMinutes, s.lostDowntime, s.lostQc, s.upstream, s.unexplained, s.topCause, s.notes]),
          ["TOTAL PENYEBAB ASLI", "", "", "", a.total.dtMinutes, a.total.lostDowntime, a.total.lostQc, "", a.total.unexplained, "", ""],
        ]}
      />
      <Report
        csv="downtime-per-penyebab"
        title="B. Downtime per penyebab dan tahap (menit)"
        head={["Penyebab", ...STAGES.map((s) => s.name), "Total"]}
        rows={[
          ...a.matrix.map((m) => [m.cause, ...m.minutes, m.total]),
          ["TOTAL", ...a.matrixTotals, a.total.dtMinutes],
        ]}
      />
      <Report
        title="C. Ringkasan penyebab asli"
        head={["Penyebab", "Unit hilang", "Persen"]}
        rows={[
          ...a.summary.map((s) => [s.label, s.units, pct(s.pct)]),
          ["Total", a.summary.reduce((t, s) => t + s.units, 0), ""],
        ]}
      />
      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">D. Catatan alasan</h2>
        <ActionForm action={addVarianceNoteAction} submit="Tambah catatan" className={`${formCardClass} grid items-end gap-4 space-y-0 sm:grid-cols-[auto_auto_1fr_auto]`}>
          <Field label="Tanggal"><Input type="date" name="date" defaultValue={p.today} required /></Field>
          <Field label="Tahap">
            <select name="stage" required className={selectClass}>
              {STAGES.map((s) => <option key={s.name}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="Alasan"><Input name="reason" maxLength={300} required /></Field>
        </ActionForm>
        <Report head={["Tanggal", "Tahap", "Alasan"]} rows={p.notes.map((n) => [fmtDay(n.day), n.stage, n.reason])} empty="Belum ada catatan." />
      </section>
    </Page>
  );
}
