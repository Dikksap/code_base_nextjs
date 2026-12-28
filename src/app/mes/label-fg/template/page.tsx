import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FileCog } from "lucide-react";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { PageLoading } from "@/components/page-loading";
import { Button } from "@/components/ui/button";
import { loadSnapshotDb } from "@/features/mes/queries";
import { SAMPLE_FG, fgDetails } from "@/features/label/label-data";
import { TemplateEditor, type EditableTemplate } from "@/features/label/template-editor";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Template Label FG — MES" };

type Query = Promise<{ id?: string }>;

export default function LabelTemplatePage({ searchParams }: { searchParams: Query }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <LabelTemplateContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LabelTemplateContent({ searchParams }: { searchParams: Query }) {
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN") redirect("/mes/label-fg");

  const [q, templates, S] = await Promise.all([
    searchParams,
    db.labelTemplate.findMany({ orderBy: { name: "asc" } }),
    loadSnapshotDb(),
  ]);
  const row = templates.find((t) => String(t.id) === q.id) ?? null;
  const current: EditableTemplate | null = row
    ? { ...row, fields: [...row.fields] }
    : null;
  const sample = fgDetails(S)[0] ?? SAMPLE_FG;

  return (
    <main className={pageContainerClass}>
      <PageHeader
        icon={FileCog}
        title="Template Label Finished Goods"
        description="Atur desain label: ukuran kertas, warna aksen, gambar/logo, dan field yang tampil. Perubahan tidak mengubah catatan cetak yang sudah terjadi."
        actions={<Button asChild variant="outline"><Link href="/mes/label-fg">Cetak label</Link></Button>}
      />
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant={current ? "outline" : "default"}>
          <Link href="/mes/label-fg/template">+ Template baru</Link>
        </Button>
        {templates.map((t) => (
          <Button key={t.id} asChild size="sm" variant={current?.id === t.id ? "default" : "outline"}>
            <Link href={`/mes/label-fg/template?id=${t.id}`}>
              {t.name} ({t.widthMm} × {t.heightMm} mm){t.isDefault ? " · default" : ""}{t.active ? "" : " (nonaktif)"}
            </Link>
          </Button>
        ))}
      </div>
      <TemplateEditor key={current?.id ?? 0} current={current} sample={sample} />
    </main>
  );
}
