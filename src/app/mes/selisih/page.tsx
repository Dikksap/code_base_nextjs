import { Suspense } from "react";
import { SearchCheck } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { STAGES } from "@/domain/jadwal/realisasi";
import { fmtDay } from "@/domain/jadwal/tanggal";
import { analyzeSelisih, type SelisihStage } from "@/domain/laporan/selisih";
import { ActionForm } from "@/features/laporan/action-form";
import { addVarianceNoteAction } from "@/features/laporan/actions";
import { BarChart } from "@/features/laporan/charts";
import { isDay, num, pct } from "@/features/laporan/format";
import { loadPlanning, selisihInput } from "@/features/laporan/queries";
import { FilterBar, Page, Report } from "@/features/laporan/report";
import { Field, formCardClass, selectClass } from "@/features/mes/form-ui";

export const metadata = { title: "Analisis Selisih — MES" };

/** Bagian kekurangan; warna selalu disertai angka dan nama di bawah batang. */
const PARTS = [
  { key: "lostDowntime", label: "Downtime", color: "var(--viz-2)" },
  { key: "lostQc", label: "Tidak lolos QC", color: "var(--viz-3)" },
  { key: "upstream", label: "Pasokan tahap sebelumnya kurang", color: "var(--muted-foreground)" },
  { key: "unexplained", label: "Belum terjelaskan", color: "var(--viz-4)" },
] as const;

function Swatch({ color }: { color: string }) {
  return <span aria-hidden className="inline-block size-2.5 rounded-sm" style={{ background: color }} />;
}

function StageRow({ s }: { s: SelisihStage }) {
  const whole = Math.max(1, s.target, s.actual);
  const width = (v: number) => `${(v / whole) * 100}%`;
  return (
    <div className="space-y-1.5 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="text-sm font-semibold">{s.stage}</p>
        <p className="text-sm tabular-nums">
          {num(s.actual)} dari {num(s.target)} pcs
          <span className={s.gap ? "ml-2 font-semibold text-red-700" : "ml-2 font-semibold text-emerald-700"}>{s.gap ? `kurang ${num(s.gap)}` : "tercapai"}</span>
        </p>
      </div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded bg-muted" aria-hidden>
        <div style={{ width: width(s.actual), background: "var(--viz-1)" }} />
        {PARTS.map((part) => (s[part.key] > 0 ? <div key={part.key} title={`${part.label}: ${num(s[part.key])}`} style={{ width: width(s[part.key]), background: part.color }} /> : null))}
      </div>
      {s.gap ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {PARTS.map((part) => (s[part.key] > 0 ? (
            <li key={part.key} className="flex items-center gap-1.5"><Swatch color={part.color} />{part.label} {num(s[part.key])}</li>
          ) : null))}
        </ul>
      ) : null}
      {s.topCause !== "-" ? <p className="text-xs">Downtime terbesar: {s.topCause} dari total {num(s.dtMinutes)} mnt.</p> : null}
      {s.notes !== "-" ? <p className="text-xs text-muted-foreground">Catatan: {s.notes}</p> : null}
    </div>
  );
}

export default function SelisihPage({ searchParams }: { searchParams: Promise<{ dari?: string; sampai?: string }> }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <SelisihContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SelisihContent({ searchParams }: { searchParams: Promise<{ dari?: string; sampai?: string }> }) {
  const q = await searchParams;
  const p = await loadPlanning();
  const from = isDay(q.dari) ?? p.settings.startDate;
  const to = isDay(q.sampai) ?? p.today;
  const a = analyzeSelisih(selisihInput(p), from, to, p.demand.decalCap);
  const causes = a.matrix.filter((m) => m.total > 0).sort((x, y) => y.total - x.total);
  const last = a.stages.at(-1)!;
  const worst = a.stages.reduce((x, y) => (y.lostDowntime + y.lostQc + y.unexplained > x.lostDowntime + x.lostQc + x.unexplained ? y : x));
  const real = worst.lostDowntime + worst.lostQc + worst.unexplained;
  const tiles = [
    { label: "Barang jadi (QC 2)", value: `${num(last.actual)} / ${num(last.target)}`, hint: last.target ? `${pct(last.actual / last.target)} dari target periode ini` : "tidak ada target" },
    { label: "Kurang dari target", value: num(last.gap), hint: "pcs barang jadi" },
    { label: "Total downtime", value: `${num(Math.round(a.total.dtMinutes / 60))} jam`, hint: causes[0] ? `terbanyak: ${causes[0].cause}` : "tidak ada downtime" },
    { label: "Sumber masalah terbesar", value: real ? worst.stage : "-", hint: real ? `${num(real)} pcs hilang di tahap ini sendiri` : "tidak ada" },
  ];
  return (
    <Page>
      <PageHeader icon={SearchCheck} title="Analisis Selisih Target" description="Kenapa realisasi di bawah target: downtime, tidak lolos QC, efek dari tahap sebelumnya, dan sisa yang belum terjelaskan." />
      <FilterBar>
        <Field label="Dari tanggal"><Input type="date" name="dari" defaultValue={from} /></Field>
        <Field label="Sampai tanggal"><Input type="date" name="sampai" defaultValue={to} /></Field>
      </FilterBar>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label} className="p-4">
            <p className="text-sm font-medium text-muted-foreground">{t.label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{t.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t.hint}</p>
          </Card>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Realisasi dan penyebab kekurangan per tahap</h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {[{ label: "Realisasi", color: "var(--viz-1)" }, ...PARTS].map((x) => <li key={x.label} className="flex items-center gap-1.5"><Swatch color={x.color} />{x.label}</li>)}
        </ul>
        <Card className="divide-y">{a.stages.map((s) => <StageRow key={s.stage} s={s} />)}</Card>
      </section>

      {causes.length ? (
        <Card className="space-y-3 p-4">
          <h2 className="text-sm font-semibold">Downtime per penyebab (menit)</h2>
          <BarChart labels={causes.map((c) => c.cause)} series={[{ label: "Menit", values: causes.map((c) => c.total) }]} />
        </Card>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">Catatan alasan</h2>
        <ActionForm action={addVarianceNoteAction} submit="Tambah catatan" className={`${formCardClass} grid items-end gap-4 space-y-0 sm:grid-cols-[auto_auto_1fr_auto]`}>
          <Field label="Tanggal"><Input type="date" name="date" defaultValue={p.realToday} required /></Field>
          <Field label="Tahap">
            <select name="stage" required className={selectClass}>
              {STAGES.map((s) => <option key={s.name}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="Alasan"><Input name="reason" maxLength={300} required /></Field>
        </ActionForm>
        <Report head={["Tanggal", "Tahap", "Alasan"]} rows={p.notes.map((n) => [fmtDay(n.day), n.stage, n.reason])} empty="Belum ada catatan." />
      </section>

      <details>
        <summary className="cursor-pointer text-sm font-semibold">Rincian angka dan unduh CSV</summary>
        <div className="mt-4 space-y-6">
          <Report
            csv="selisih-per-tahap"
            title="Selisih per tahap dan penyebabnya"
            head={["Tahap", "Target", "Realisasi", "Selisih (kurang)", "Downtime (menit)", "Hilang: downtime", "Hilang: tidak lolos QC", "Akibat tahap sebelumnya", "Belum terjelaskan", "Penyebab downtime terbesar", "Alasan yang dicatat"]}
            rows={[
              ...a.stages.map((s) => [s.stage, s.target, s.actual, s.gap, s.dtMinutes, s.lostDowntime, s.lostQc, s.upstream, s.unexplained, s.topCause, s.notes]),
              ["TOTAL PENYEBAB ASLI", "", "", "", a.total.dtMinutes, a.total.lostDowntime, a.total.lostQc, "", a.total.unexplained, "", ""],
            ]}
          />
          <Report
            csv="downtime-per-penyebab"
            title="Downtime per penyebab dan tahap (menit)"
            head={["Penyebab", ...STAGES.map((s) => s.name), "Total"]}
            rows={[
              ...a.matrix.map((m) => [m.cause, ...m.minutes, m.total]),
              ["TOTAL", ...a.matrixTotals, a.total.dtMinutes],
            ]}
          />
          <Report
            title="Ringkasan penyebab asli"
            head={["Penyebab", "Unit hilang", "Persen"]}
            rows={[
              ...a.summary.map((s) => [s.label, s.units, pct(s.pct)]),
              ["Total", a.summary.reduce((t, s) => t + s.units, 0), ""],
            ]}
          />
        </div>
      </details>
    </Page>
  );
}
