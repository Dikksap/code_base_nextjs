import { TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { STAGES, dailyRows, stageStatus } from "@/domain/jadwal/realisasi";
import { addDays, fmtDay } from "@/domain/jadwal/tanggal";
import { num, pct } from "@/features/laporan/format";
import { loadPlanning } from "@/features/laporan/queries";
import { Page, Report } from "@/features/laporan/report";

export const metadata = { title: "Realisasi Harian — MES" };

export default async function RealisasiPage() {
  const p = await loadPlanning();
  // Kurva S: 120 hari sejak tanggal mulai; realisasi setelah hari ini dikosongkan.
  const curve = dailyRows(p.S, p.capacity, p.settings.startDate, p.holidays, addDays(p.settings.startDate, 119));
  const todayRow = curve.findLast((r) => r.day <= p.today);
  const isToday = todayRow?.day === p.today;
  return (
    <Page>
      <PageHeader
        icon={TrendingUp}
        title="Realisasi vs Target Harian"
        description={`Hari ini ${fmtDay(p.today)}. Total target PO ${num(p.demand.totalTarget)} pcs (Motif ${num(p.demand.motifTarget)}), kebutuhan tiap tahap ${num(p.demand.need)} pcs, kapasitas Decal efektif ${num(p.demand.decalCap)} pcs/hari.`}
      />
      <Report
        title="Ringkasan per tahap"
        head={["Tahap", "Kapasitas (pcs/hari)", "Target kumulatif", "Realisasi kumulatif", "Selisih", "Pencapaian", "Target hari ini", "Realisasi hari ini", "Pencapaian hari ini", "Status"]}
        rows={STAGES.map(({ name }) => {
          const t = todayRow?.cumTarget[name] ?? 0;
          const a = todayRow?.cumActual[name] ?? 0;
          const dt = (isToday && todayRow?.target[name]) || 0;
          const da = (isToday && todayRow?.actual[name]) || 0;
          return [name, Math.round(p.demand.stageCap[name]), t, a, a - t, t ? pct(a / t) : "-", dt, da, dt ? pct(da / dt) : "-", stageStatus(t, a)];
        })}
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
    </Page>
  );
}
