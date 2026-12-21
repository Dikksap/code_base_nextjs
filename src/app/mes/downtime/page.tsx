import { Suspense } from "react";
import { TimerOff } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader } from "@/components/page-header";
import { Input } from "@/components/ui/input";
import { fmtDay } from "@/domain/jadwal/tanggal";
import { DOWNTIME_CAUSES } from "@/domain/laporan/selisih";
import { ActionForm } from "@/features/laporan/action-form";
import { addDowntimeAction } from "@/features/laporan/actions";
import { loadPlanning } from "@/features/laporan/queries";
import { Page, Report } from "@/features/laporan/report";
import { Field, formCardClass, selectClass } from "@/features/mes/form-ui";

export const metadata = { title: "Downtime — MES" };

export default function DowntimePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <DowntimeContent />
    </Suspense>
  );
}

async function DowntimeContent() {
  const p = await loadPlanning();
  const processes = p.S.processes
    .filter((x) => x.active && (x.kind === "Produksi" || x.kind === "QC"))
    .sort((a, b) => a.id.localeCompare(b.id));
  return (
    <Page>
      <PageHeader icon={TimerOff} title="Downtime" description="Dipakai analisis selisih untuk menghitung unit yang hilang." />
      <ActionForm action={addDowntimeAction} submit="Simpan downtime" className={`${formCardClass} grid items-end gap-4 space-y-0 sm:grid-cols-3`}>
        <Field label="Tanggal"><Input type="date" name="date" defaultValue={p.realToday} required /></Field>
        <Field label="Tahap">
          <select name="processId" required className={selectClass}>
            {processes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </Field>
        <Field label="Penyebab">
          <select name="cause" className={selectClass}>
            {DOWNTIME_CAUSES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Jam mulai"><Input type="time" name="startTime" required /></Field>
        <Field label="Jam selesai"><Input type="time" name="endTime" required /></Field>
        <Field label="Nama mesin"><Input name="machine" maxLength={100} /></Field>
        <Field label="Keterangan"><Input name="note" maxLength={300} /></Field>
      </ActionForm>
      <Report
        title="Riwayat downtime" csv="downtime"
        head={["Tanggal", "Tahap", "Mesin", "Mulai", "Selesai", "Durasi (menit)", "Penyebab", "Keterangan"]}
        rows={p.downtime.map((d) => [fmtDay(d.day), p.S.processes.find((x) => x.id === d.processId)?.name ?? d.processId, d.machine || "-", d.startTime || "-", d.endTime || "-", d.minutes, d.cause, d.note || "-"])}
      />
    </Page>
  );
}
