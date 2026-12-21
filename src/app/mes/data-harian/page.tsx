import { Suspense } from "react";
import { NotebookPen } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader } from "@/components/page-header";
import { Input } from "@/components/ui/input";
import { DIVISIONS } from "@/domain/jadwal/types";
import { fmtDay } from "@/domain/jadwal/tanggal";
import { ActionForm } from "@/features/laporan/action-form";
import { applyAveragesAction, saveDailyAction } from "@/features/laporan/actions";
import { pct } from "@/features/laporan/format";
import { loadPlanning } from "@/features/laporan/queries";
import { Page, Report } from "@/features/laporan/report";
import { Field, formCardClass, selectClass } from "@/features/mes/form-ui";

export const metadata = { title: "Data Harian — MES" };

const DAY_TYPES = { HARI_PENUH: "Hari penuh", SABTU: "Sabtu", LAINNYA: "Lainnya" } as const;
const avg = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2 : null;
};

export default function DataHarianPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <DataHarianContent />
    </Suspense>
  );
}

async function DataHarianContent() {
  const p = await loadPlanning();
  const label = (key: string) => DIVISIONS.find((d) => d.key === key)?.label ?? key;
  const summary = DIVISIONS.map(({ key, label: name }) => {
    const own = p.daily.filter((r) => r.division === key);
    const full = own.filter((r) => r.dayType === "HARI_PENUH" && !(r.auto && r.day === p.today));
    const values = full.map((r) => r.processed);
    const processed = values.reduce((a, b) => a + b, 0);
    const ok = full.reduce((t, r) => t + r.ok, 0);
    const saturday = avg(own.filter((r) => r.dayType === "SABTU").map((r) => r.processed));
    return [
      name, full.length, avg(values) ?? "-", median(values) ?? "-",
      values.length ? Math.min(...values) : "-", values.length ? Math.max(...values) : "-",
      processed ? pct(1 - ok / processed) : "-", saturday ?? "-",
    ];
  });
  return (
    <Page>
      <PageHeader icon={NotebookPen} title="Data Hasil Harian per Divisi" description="Terisi otomatis dari transaksi. Formulir di bawah hanya untuk koreksi atau data lama: isian manual menggantikan hitungan otomatis pada tanggal dan divisi yang sama." />
      <ActionForm action={saveDailyAction} submit="Simpan" className={`${formCardClass} grid items-end gap-4 space-y-0 sm:grid-cols-3`}>
        <Field label="Tanggal"><Input type="date" name="date" defaultValue={p.realToday} required /></Field>
        <Field label="Divisi">
          <select name="division" required className={selectClass}>
            {DIVISIONS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
          </select>
        </Field>
        <Field label="Jenis hari">
          <select name="dayType" className={selectClass}>
            {Object.entries(DAY_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Jumlah diproses (pcs)"><Input type="number" min="0" step="1" name="processed" required /></Field>
        <Field label="Jumlah OK (pcs)"><Input type="number" min="0" step="1" name="ok" required /></Field>
        <Field label="Catatan"><Input name="note" maxLength={300} /></Field>
      </ActionForm>

      <Report
        title="Ringkasan per divisi (hanya hari penuh)"
        head={["Divisi", "Jumlah hari penuh", "Rata-rata diproses", "Median", "Terendah", "Tertinggi", "Reject %", "Rata-rata Sabtu"]}
        rows={summary}
      />
      <ActionForm action={applyAveragesAction} submit="Pakai rata-rata ke formulir kapasitas" variant="outline" />
      <Report
        title="Baris data" csv="data-harian"
        head={["Tanggal", "Divisi", "Jenis hari", "Diproses", "OK", "Reject", "Reject %", "Sumber", "Catatan"]}
        rows={p.daily.map((r) => [fmtDay(r.day), label(r.division), DAY_TYPES[r.dayType], r.processed, r.ok, r.processed - r.ok, r.processed ? pct((r.processed - r.ok) / r.processed) : "-", r.auto ? "Otomatis" : "Manual", r.note || "-"])}
      />
    </Page>
  );
}
