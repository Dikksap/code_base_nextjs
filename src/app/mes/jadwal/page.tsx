import { CalendarRange } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Input } from "@/components/ui/input";
import { buildSchedule } from "@/domain/jadwal/jadwal";
import { fmtDay } from "@/domain/jadwal/tanggal";
import { ActionForm } from "@/features/laporan/action-form";
import { savePoPlanAction } from "@/features/laporan/actions";
import { loadPlanning } from "@/features/laporan/queries";
import { Page, Report } from "@/features/laporan/report";

export const metadata = { title: "Jadwal Produksi — MES" };

const day = (d: string | null) => (d ? fmtDay(d) : "di luar kalender");

export default async function JadwalPage() {
  const p = await loadPlanning();
  const rows = buildSchedule(p.S, p.capacity, p.settings, p.holidays, p.plans);
  return (
    <Page>
      <PageHeader icon={CalendarRange} title="Jadwal Produksi" description="Satu lini berurutan: prioritas terkecil dulu, lalu yang hari prosesnya paling singkat. PO Draft, Cancelled, dan Completed tidak dijadwalkan." />
      <Report
        csv="jadwal-produksi"
        title="Urutan pengerjaan"
        head={["Urutan", "PO", "Produk", "Sisa target", "Perlu diproses", "Bottleneck", "Ganti warna (hari)", "Mulai (hari ke-)", "Selesai proses (hari ke-)", "Tanggal mulai", "Selesai proses utama", "Selesai total", "Deadline", "Sisa waktu (hari)", "Status", "Prioritas"]}
        rows={rows.map((r) => [
          r.order, r.poId, r.product, r.remaining, r.toProcess, `${r.bottleneck} (${Math.round(r.bottleneckCap)} pcs/hari)`,
          r.changeover, r.startAt, r.endAt, day(r.startDate), day(r.endMainDate), day(r.endDate),
          r.deadline ? fmtDay(r.deadline) : "-", r.slackDays ?? "-", r.status, r.priority ?? "-",
        ])}
        empty="Tidak ada PO yang perlu dijadwalkan."
      />
      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">Prioritas atasan dan deadline</h2>
        <ul className="divide-y rounded-xl border bg-card">
          {rows.map((r) => (
            <li key={r.poId} className="px-4 py-3">
              <ActionForm action={savePoPlanAction} submit="Simpan" variant="outline" className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="poId" value={r.poId} />
                <span className="min-w-64 flex-1 text-sm">{r.poId} — {r.product}</span>
                <Input type="number" min="0" step="1" name="priority" defaultValue={r.priority ?? ""} aria-label={`Prioritas ${r.poId}`} placeholder="Prioritas" className="w-28" />
                <Input type="date" name="deadline" defaultValue={r.deadline ?? ""} aria-label={`Deadline ${r.poId}`} className="w-44" />
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>
    </Page>
  );
}
