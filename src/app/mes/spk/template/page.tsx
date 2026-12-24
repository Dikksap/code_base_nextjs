import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FileCog } from "lucide-react";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { PageLoading } from "@/components/page-loading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ActionForm } from "@/features/laporan/action-form";
import { Field, formCardClass, textareaClass } from "@/features/mes/form-ui";
import { saveTemplateAction } from "@/features/spk/actions";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Template SPK — MES" };

type Query = Promise<{ id?: string }>;

export default function TemplatePage({ searchParams }: { searchParams: Query }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <TemplateContent searchParams={searchParams} />
    </Suspense>
  );
}

async function TemplateContent({ searchParams }: { searchParams: Query }) {
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN") redirect("/mes/spk");
  const [q, templates] = await Promise.all([searchParams, db.spkTemplate.findMany({ orderBy: { name: "asc" } })]);
  const current = templates.find((t) => String(t.id) === q.id);

  return (
    <main className={pageContainerClass}>
      <PageHeader
        icon={FileCog}
        title="Template SPK"
        description="Isi tetap surat. Perubahan tidak mengubah SPK yang sudah terbit."
        actions={<Button asChild variant="outline"><Link href="/mes/spk">Daftar SPK</Link></Button>}
      />
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant={current ? "outline" : "default"}>
          <Link href="/mes/spk/template">+ Template baru</Link>
        </Button>
        {templates.map((t) => (
          <Button key={t.id} asChild size="sm" variant={current?.id === t.id ? "default" : "outline"}>
            <Link href={`/mes/spk/template?id=${t.id}`}>{t.name}{t.active ? "" : " (nonaktif)"}</Link>
          </Button>
        ))}
      </div>
      <ActionForm key={current?.id ?? 0} action={saveTemplateAction} submit="Simpan template" className={`${formCardClass} max-w-3xl`}>
        <input type="hidden" name="id" value={current?.id ?? ""} />
        <Field label="Nama template">
          <Input name="name" defaultValue={current?.name ?? ""} placeholder="SPK Harian" required />
        </Field>
        <Field label="Judul surat">
          <Input name="title" defaultValue={current?.title ?? "SURAT PERINTAH KERJA"} required />
        </Field>
        <Field label="Format nomor" hint="{DIV} kode divisi, {YYYY} tahun, {MM} bulan, {NNN} urutan. Keempatnya wajib.">
          <Input name="numberFormat" defaultValue={current?.numberFormat ?? "SPK/{DIV}/{YYYY}/{MM}/{NNN}"} required />
        </Field>
        <Field label="Kalimat pembuka">
          <textarea name="opening" className={textareaClass} defaultValue={current?.opening ?? "Dengan ini diperintahkan kepada operator berikut untuk melaksanakan produksi sesuai target."} />
        </Field>
        <Field label="Instruksi">
          <textarea name="instructions" className={textareaClass} defaultValue={current?.instructions ?? ""} />
        </Field>
        <Field label="Jabatan penanda tangan" hint="Satu jabatan per baris, maksimal 4.">
          <textarea name="signers" className={textareaClass} defaultValue={(current?.signers ?? ["Dibuat oleh", "Kepala Produksi", "Kepala Divisi"]).join("\n")} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={current?.active ?? true} />
          Aktif (bisa dipakai membuat SPK)
        </label>
      </ActionForm>
    </main>
  );
}
