import { Suspense } from "react";
import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { PageLoading } from "@/components/page-loading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STAGES, dailyRows, type StageName } from "@/domain/jadwal/realisasi";
import { fmtDay } from "@/domain/jadwal/tanggal";
import { dayTarget, operatorsFor } from "@/domain/spk";
import { ActionForm } from "@/features/laporan/action-form";
import { isDay } from "@/features/laporan/format";
import { loadPlanning } from "@/features/laporan/queries";
import { Field, formCardClass, selectClass, textareaClass } from "@/features/mes/form-ui";
import { createSpkAction } from "@/features/spk/actions";
import { db } from "@/lib/db";

export const metadata = { title: "Buat SPK — MES" };

type Query = Promise<{ template?: string; tanggal?: string; divisi?: string }>;

export default function SpkBaruPage({ searchParams }: { searchParams: Query }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <SpkBaru searchParams={searchParams} />
    </Suspense>
  );
}

async function SpkBaru({ searchParams }: { searchParams: Query }) {
  const q = await searchParams;
  const [p, templates] = await Promise.all([
    loadPlanning(),
    db.spkTemplate.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  const header = <PageHeader icon={FilePlus2} title="Buat SPK" description="Pilih template, tanggal, dan divisi; target terisi dari jadwal." />;
  if (!templates.length) {
    return (
      <main className={pageContainerClass}>
        {header}
        <EmptyState icon={FilePlus2} title="Belum ada template aktif" description="Admin perlu membuat template lebih dulu." />
        <Button asChild variant="outline"><Link href="/mes/spk/template">Buka template</Link></Button>
      </main>
    );
  }

  const template = templates.find((t) => String(t.id) === q.template) ?? templates[0];
  const date = isDay(q.tanggal) || p.realToday;
  const stage: StageName = STAGES.find((s) => s.name === q.divisi)?.name ?? "Buffing";
  const rows = dailyRows(p.S, p.capacity, p.settings.startDate, p.holidays, date);
  const target = dayTarget(rows, date, stage);
  const operators = operatorsFor(p.S.operators, stage);

  return (
    <main className={pageContainerClass}>
      {header}
      <form className={`${formCardClass} grid max-w-3xl items-end gap-3 space-y-0 sm:grid-cols-4`}>
        <Field label="Template">
          <select name="template" defaultValue={template.id} className={selectClass}>
            {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
        <Field label="Tanggal">
          <Input type="date" name="tanggal" defaultValue={date} required />
        </Field>
        <Field label="Divisi">
          <select name="divisi" defaultValue={stage} className={selectClass}>
            {STAGES.map((s) => <option key={s.name}>{s.name}</option>)}
          </select>
        </Field>
        <Button type="submit" variant="outline">Tampilkan target</Button>
      </form>

      <ActionForm
        key={`${template.id}-${date}-${stage}`}
        action={createSpkAction}
        submit="Terbitkan SPK"
        className={`${formCardClass} max-w-3xl`}
      >
        <input type="hidden" name="templateId" value={template.id} />
        <input type="hidden" name="date" value={date} />
        <input type="hidden" name="stage" value={stage} />
        <p className="text-sm font-medium">{stage} — {fmtDay(date)}</p>
        <Field
          label="Target (pcs)"
          hint={target ? "Dari jadwal produksi. Boleh diubah." : "Jadwal tidak punya target pada tanggal ini. Isi manual."}
        >
          <Input type="number" name="target" min={1} step={1} defaultValue={target || ""} required />
        </Field>
        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium">Operator bertugas</legend>
          {operators.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada operator aktif di divisi ini. Tambahkan di Master Data → Operator.</p>
          ) : (
            operators.map((o) => (
              <label key={o.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="operators" value={o.name ?? ""} defaultChecked />
                {o.name}
              </label>
            ))
          )}
        </fieldset>
        <Field label="Catatan (opsional)">
          <textarea name="note" className={textareaClass} />
        </Field>
      </ActionForm>
    </main>
  );
}
