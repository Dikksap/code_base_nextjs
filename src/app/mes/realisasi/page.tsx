import { Suspense } from "react";
import Link from "next/link";
import { TrendingUp } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { STAGES, dailyRows, stageStatus, type StageName, type StageStatus } from "@/domain/jadwal/realisasi";
import { addDays, fmtDay } from "@/domain/jadwal/tanggal";
import { LineChart } from "@/features/laporan/charts";
import { isDay, num, pct } from "@/features/laporan/format";
import { loadPlanning } from "@/features/laporan/queries";
import { FilterBar, Page, Report } from "@/features/laporan/report";
import { Field } from "@/features/mes/form-ui";

export const metadata = { title: "Realisasi Harian — MES" };

const TONE: Record<StageStatus, string> = {
  Sesuai: "bg-emerald-100 text-emerald-800", Mepet: "bg-amber-100 text-amber-800",
  Tertinggal: "bg-red-100 text-red-800", "-": "bg-muted text-muted-foreground",
};
const short = (day: string) => fmtDay(day).replace(/^\S+,? /, "").replace(/ \d{4}$/, "");

export default function RealisasiPage({ searchParams }: { searchParams: Promise<{ tanggal?: string; tahap?: string }> }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <RealisasiContent searchParams={searchParams} />
    </Suspense>
  );
}

async function RealisasiContent({ searchParams }: { searchParams: Promise<{ tanggal?: string; tahap?: string }> }) {
  const q = await searchParams;
  const p = await loadPlanning();
  // Kurva S: 120 hari sejak tanggal mulai; realisasi setelah hari ini dikosongkan.
  const curve = dailyRows(p.S, p.capacity, p.settings.startDate, p.holidays, addDays(p.settings.startDate, 119));
  const picked = isDay(q.tanggal);
  const date = picked && picked < p.today ? picked : p.today;
  const stage: StageName = STAGES.find((s) => s.name === q.tahap)?.name ?? "QC 2";

  const past = curve.filter((r) => r.day <= date);
  const row = past.at(-1);
  const stations = STAGES.map(({ name }) => {
    const target = row?.cumTarget[name] ?? 0;
    const actual = row?.cumActual[name] ?? 0;
    const onDay = row?.day === date;
    return {
      name, target, actual, gap: actual - target, status: stageStatus(target, actual),
      dayTarget: onDay ? row.target[name] : 0, dayActual: onDay ? row.actual[name] : 0,
    };
  });
  const finished = stations.at(-1)!;
  const behind = stations.filter((s) => s.status === "Tertinggal");
  const worst = stations.reduce((a, b) => (b.gap < a.gap ? b : a));

  // Grafik berhenti setelah target penuh tercapai dan tanggal terpilih terlewati.
  const full = curve.findIndex((r) => r.cumTarget[stage] >= p.demand.need);
  const end = Math.max(past.length, full < 0 ? curve.length : full + 1);
  const chart = curve.slice(0, end);

  const downtime = (day: string) => p.downtime.filter((d) => d.day === day).reduce((t, d) => t + d.minutes, 0);
  const recent = past.filter((r) => STAGES.some(({ name }) => r.target[name] || r.actual[name])).slice(-14).reverse();
  const href = (tahap: string) => `/mes/realisasi?${new URLSearchParams({ tahap, ...(date !== p.today ? { tanggal: date } : {}) })}`;

  return (
    <Page>
      <PageHeader
        icon={TrendingUp}
        title="Realisasi vs Target Harian"
        description={`Posisi ${fmtDay(date)}${p.today !== p.realToday && date === p.today ? " (simulasi: data terakhir)" : ""}. Kebutuhan tiap tahap ${num(p.demand.need)} pcs.`}
      />

      <FilterBar>
        <Field label="Lihat posisi tanggal"><Input type="date" name="tanggal" defaultValue={date} min={p.settings.startDate} max={p.today} /></Field>
        <input type="hidden" name="tahap" value={stage} />
      </FilterBar>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Barang jadi (kumulatif)", value: `${num(finished.actual)} / ${num(finished.target)}`, hint: finished.target ? `${pct(finished.actual / finished.target)} dari target` : "belum ada target" },
          { label: "Barang jadi hari itu", value: `${num(finished.dayActual)} / ${num(finished.dayTarget)}`, hint: finished.dayTarget ? `${pct(finished.dayActual / finished.dayTarget)} dari target harian` : row?.day === date && row.factor ? "jadwal target sudah habis, mengejar kekurangan" : "bukan hari kerja" },
          { label: "Tahap tertinggal", value: `${behind.length} dari ${stations.length}`, hint: behind.length ? "di bawah 90% target kumulatif" : "semua sesuai atau mepet" },
          { label: "Paling tertinggal", value: worst.gap < 0 ? worst.name : "-", hint: worst.gap < 0 ? `kurang ${num(-worst.gap)} pcs` : "tidak ada" },
        ].map((t) => (
          <Card key={t.label} className="p-4">
            <p className="text-sm font-medium text-muted-foreground">{t.label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{t.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t.hint}</p>
          </Card>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Kumulatif per tahap (klik untuk lihat grafiknya)</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
          {stations.map((s) => (
            <Link key={s.name} href={href(s.name)} scroll={false} aria-current={s.name === stage ? "true" : undefined} className={`flex flex-col gap-2 rounded-xl border bg-card p-3 hover:bg-accent ${s.name === stage ? "border-primary ring-1 ring-primary" : ""}`}>
              <span className="text-sm font-medium">{s.name}</span>
              <span className="text-xl font-semibold tabular-nums">{s.target ? pct(s.actual / s.target) : "-"}</span>
              <span className="text-xs tabular-nums text-muted-foreground">{num(s.actual)} / {num(s.target)}</span>
              <span className={`w-fit rounded-full px-2 py-0.5 text-xs font-medium ${TONE[s.status]}`}>{s.status}</span>
            </Link>
          ))}
        </div>
      </section>

      <Card className="space-y-3 p-4">
        <h2 className="text-sm font-semibold">Kurva S {stage}: target dan realisasi kumulatif (pcs)</h2>
        <LineChart
          labels={chart.map((r) => short(r.day))}
          series={[
            { label: "Target", values: chart.map((r) => r.cumTarget[stage]), dashed: true },
            { label: "Realisasi", values: chart.map((r) => (r.day <= date ? r.cumActual[stage] : null)) },
          ]}
        />
      </Card>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Hasil per hari, 14 hari kerja terakhir (realisasi / target)</h2>
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left">
                <th className="p-2 font-medium">Tanggal</th>
                {STAGES.map((s) => <th key={s.name} className="p-2 text-right font-medium">{s.name}</th>)}
                <th className="p-2 text-right font-medium">Downtime</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((r) => (
                <tr key={r.day} className="border-b last:border-0">
                  <td className="whitespace-nowrap p-2">{fmtDay(r.day)}</td>
                  {STAGES.map(({ name }) => {
                    const a = r.actual[name], t = r.target[name];
                    const tone = !t ? "" : a >= t ? "bg-emerald-50" : a >= t * 0.9 ? "bg-amber-50" : "bg-red-50";
                    return (
                      <td key={name} className={`whitespace-nowrap p-2 text-right tabular-nums ${tone}`}>
                        <span className="font-medium">{num(a)}</span> <span className="text-xs text-muted-foreground">/ {num(t)}</span>
                      </td>
                    );
                  })}
                  <td className="whitespace-nowrap p-2 text-right tabular-nums">{downtime(r.day) ? `${num(downtime(r.day))} mnt` : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <p className="text-xs text-muted-foreground">
          Hijau: mencapai target. Kuning: minimal 90%. Merah: di bawah 90%. Penjelasan per hari ada di <Link href="/mes/riwayat-selisih" className="underline">Riwayat Selisih</Link>.
        </p>
      </section>

      <details>
        <summary className="cursor-pointer text-sm font-semibold">Rincian angka dan unduh CSV</summary>
        <div className="mt-4 space-y-6">
          <Report
            title="Ringkasan per tahap"
            head={["Tahap", "Kapasitas (pcs/hari)", "Target kumulatif", "Realisasi kumulatif", "Selisih", "Pencapaian", "Target hari itu", "Realisasi hari itu", "Status"]}
            rows={stations.map((s) => [s.name, Math.round(p.demand.stageCap[s.name]), s.target, s.actual, s.gap, s.target ? pct(s.actual / s.target) : "-", s.dayTarget, s.dayActual, s.status])}
          />
          <Report
            csv="kurva-s"
            title="Data Kurva S (kumulatif)"
            head={["Tanggal", "TARGET (total PO)", ...STAGES.flatMap(({ name }) => [`${name} target`, `${name} realisasi`])]}
            rows={curve.map((r) => [
              fmtDay(r.day), r.cumTarget.Decal,
              ...STAGES.flatMap(({ name }) => [r.cumTarget[name], r.day <= p.today ? r.cumActual[name] : "-"]),
            ])}
          />
        </div>
      </details>
    </Page>
  );
}
