import { Suspense } from "react";
import { Gauge } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader } from "@/components/page-header";
import { Input } from "@/components/ui/input";
import { buildSchedule } from "@/domain/jadwal/jadwal";
import { fmtDay } from "@/domain/jadwal/tanggal";
import { ActionForm } from "@/features/laporan/action-form";
import { saveCapacityAction } from "@/features/laporan/actions";
import { num, pct } from "@/features/laporan/format";
import { loadPlanning } from "@/features/laporan/queries";
import { Page, Report } from "@/features/laporan/report";
import { Field, formCardClass, selectClass } from "@/features/mes/form-ui";

export const metadata = { title: "Kapasitas — MES" };

const INPUTS = [
  ["workers", "Orang / stasiun"], ["minutesPerUnit", "Menit per unit"], ["lossMinutesPerDay", "Waktu hilang (mnt)"],
  ["rejectPct", "Reject %"], ["waitHours", "Tunggu (jam)"], ["knownCapacity", "ATAU kapasitas diketahui"],
] as const;

export default function KapasitasPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <KapasitasContent />
    </Suspense>
  );
}

async function KapasitasContent() {
  const p = await loadPlanning();
  const cap = p.capacity;
  const schedule = buildSchedule(p.S, cap, p.settings, p.holidays, p.plans);
  const totalRemaining = schedule.reduce((t, r) => t + r.remaining, 0);
  const cumulative = schedule.map((_, i) => schedule.slice(0, i + 1).reduce((t, r) => t + r.remaining, 0));
  return (
    <Page>
      <PageHeader icon={Gauge} title="Data Kapasitas Produksi" description="Isi data lapangan per divisi. Jadwal, target harian, dan analisis selisih langsung mengikuti angka ini." />
      <ActionForm action={saveCapacityAction} submit="Simpan formulir" className={`${formCardClass} space-y-4`}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Pakai hasil formulir untuk jadwal?">
            <select name="useForm" defaultValue={p.form.useForm ? "ya" : "tidak"} className={selectClass}>
              <option value="ya">Ya</option>
              <option value="tidak">Tidak (pakai angka lama)</option>
            </select>
          </Field>
          <Field label="Jam kerja efektif per hari penuh"><Input type="number" step="any" min="0" name="effectiveHours" defaultValue={p.form.effectiveHours ?? ""} /></Field>
          <Field label="Waktu ganti warna/decal (menit)"><Input type="number" step="any" min="0" name="changeoverMinutes" defaultValue={p.form.changeoverMinutes ?? ""} /></Field>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-muted-foreground">
                <th className="py-2 pr-2">Divisi</th>
                {INPUTS.map(([, label]) => <th key={label} className="px-1 py-2">{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {cap.divisions.map((d) => (
                <tr key={d.key}>
                  <th scope="row" className="py-1 pr-2 text-left font-medium">{d.label}</th>
                  {INPUTS.map(([name, label]) => {
                    const v = name === "rejectPct" && d.rejectPct != null ? Math.round(d.rejectPct * 10000) / 100 : d[name];
                    return (
                      <td key={name} className="px-1 py-1">
                        <Input type="number" step="any" min="0" name={`${d.key}.${name}`} defaultValue={v ?? ""} aria-label={`${d.label}: ${label}`} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ActionForm>

      <Report
        title="Hasil perhitungan"
        description={`Divisi paling lambat: ${cap.slowest.label}. Target output akhir per hari penuh: ${num(cap.finalPerDay)} pcs (yield ${pct(cap.yield)}).`}
        head={["Divisi", "Kapasitas dihitung", "Output OK (Senin-Jumat)", "Output OK Sabtu", "Angka lama", "Dipakai di jadwal", "Sumber angka"]}
        rows={cap.divisions.map((d) => [d.label, d.computed ?? "-", d.outputOk ?? "-", d.outputSaturday ?? "-", d.legacyCapacity, d.used, d.source])}
      />
      <Report
        title="Perkiraan selesai kumulatif per PO"
        head={["PO dan produk", "Sisa target", "Kumulatif sisa", "Persen kumulatif", "Perkiraan selesai", "Deadline", "Sisa waktu (hari)", "Status", "Divisi penentu"]}
        rows={schedule.map((r, i) => [
          `${r.poId} | ${r.product}`, r.remaining, cumulative[i]!, totalRemaining ? pct(cumulative[i]! / totalRemaining) : "-",
          r.endDate ? fmtDay(r.endDate) : "di luar kalender", r.deadline ? fmtDay(r.deadline) : "-", r.slackDays ?? "-", r.status,
          `${r.bottleneck} (${num(r.bottleneckCap)} pcs/hari)`,
        ])}
      />
    </Page>
  );
}
