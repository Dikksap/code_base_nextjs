import { Suspense } from "react";
import { CalendarCog } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader } from "@/components/page-header";
import { Input } from "@/components/ui/input";
import { buildCalendar } from "@/domain/jadwal/kalender";
import { fmtDay } from "@/domain/jadwal/tanggal";
import { ActionForm } from "@/features/laporan/action-form";
import { addHolidayAction, removeHolidayAction, saveScheduleAction } from "@/features/laporan/actions";
import { loadPlanning } from "@/features/laporan/queries";
import { Page, Report } from "@/features/laporan/report";
import { Field, formCardClass } from "@/features/mes/form-ui";

export const metadata = { title: "Pengaturan Jadwal — MES" };

export default function PengaturanJadwalPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PengaturanJadwalContent />
    </Suspense>
  );
}

async function PengaturanJadwalContent() {
  const p = await loadPlanning();
  const s = p.settings;
  const fields: [string, string, number][] = [
    ["bufferWorkdays", "Cadangan sebelum deadline (hari kerja)", s.bufferWorkdays],
    ["handoffWorkdays", "Estafet antar proses (hari kerja)", s.handoffWorkdays],
    ["dryAfterBasecoat", "Pengeringan setelah Basecoat (hari kerja)", s.dryAfterBasecoat],
    ["dryAfterTopcoat", "Pengeringan setelah Topcoat (hari kerja)", s.dryAfterTopcoat],
    ["colorChangeMinutes", "Waktu ganti warna (menit)", s.colorChangeMinutes],
    ["workHoursPerDay", "Jam kerja hari penuh (jam)", s.workHoursPerDay],
    ["overallYield", "Yield keseluruhan (%)", Math.round(s.overallYield * 10000) / 100],
  ];
  const calendar = buildCalendar(s.startDate, p.holidays, 90);
  return (
    <Page>
      <PageHeader icon={CalendarCog} title="Pengaturan Jadwal" description="Parameter jadwal dan hari tidak produksi. Jam kerja, waktu ganti, yield, dan pengeringan digantikan angka formulir kapasitas bila formulirnya dipakai." />
      <ActionForm action={saveScheduleAction} submit="Simpan pengaturan" className={`${formCardClass} grid gap-4 space-y-0 sm:grid-cols-2`}>
        <Field label="Tanggal mulai produksi nyata"><Input type="date" name="startDate" defaultValue={s.startDate} required /></Field>
        {fields.map(([name, label, value]) => (
          <Field key={name} label={label}><Input type="number" step="any" min="0" name={name} defaultValue={value} required /></Field>
        ))}
      </ActionForm>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">Hari libur</h2>
        <ActionForm action={addHolidayAction} submit="Tambah" className="flex flex-wrap items-end gap-3">
          <Field label="Tanggal"><Input type="date" name="date" required /></Field>
          <Field label="Keterangan"><Input name="name" maxLength={100} /></Field>
        </ActionForm>
        <ul className="divide-y rounded-xl border bg-card">
          {p.holidayList.map((h) => (
            <li key={h.date} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
              <span>{fmtDay(h.date)}{h.name ? ` — ${h.name}` : ""}</span>
              <ActionForm action={removeHolidayAction} submit="Hapus" variant="ghost">
                <input type="hidden" name="date" value={h.date} />
              </ActionForm>
            </li>
          ))}
          {p.holidayList.length === 0 ? <li className="px-4 py-3 text-sm text-muted-foreground">Belum ada hari libur.</li> : null}
        </ul>
      </section>

      <Report
        title="Kalender produksi (90 hari)"
        head={["Tanggal", "Kapasitas hari", "Kumulatif"]}
        rows={calendar.map((d) => [fmtDay(d.day), d.factor, d.cum])}
      />
    </Page>
  );
}
