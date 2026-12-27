import { Suspense } from "react";
import Link from "next/link";
import { Printer, ScanBarcode } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { PageLoading } from "@/components/page-loading";
import { Button } from "@/components/ui/button";
import { normalizeCodeSegment } from "@/domain/label";
import { stamp } from "@/features/laporan/format";
import { loadSnapshotDb } from "@/features/mes/queries";
import { fgDetails } from "@/features/label/label-data";
import { LabelPrintPanel, type PrintableTemplate } from "@/features/label/label-print-panel";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Cetak Label FG — MES" };

type Query = Promise<{ product?: string }>;

export default function LabelFgPage({ searchParams }: { searchParams: Query }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <LabelFgContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LabelFgContent({ searchParams }: { searchParams: Query }) {
  const [q, templates, prints, user] = await Promise.all([
    searchParams,
    db.labelTemplate.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.labelPrint.findMany({ orderBy: { id: "desc" }, take: 30 }),
    getCurrentUser(),
  ]);
  const S = await loadSnapshotDb();
  const counters = await db.fgBarcodeCounter.findMany();
  const lastSeq = new Map(counters.map((c) => [`${c.date}:${c.productCode}`, c.lastSeq]));
  const lots = fgDetails(S)
    .map((l) => ({
      ...l,
      nextSeq: (lastSeq.get(`${l.dateCode}:${normalizeCodeSegment(l.productId)}`) ?? 0) + 1,
    }));

  const printable: PrintableTemplate[] = templates.map((t) => ({
    id: t.id,
    name: t.name,
    title: t.title,
    header: t.header,
    footer: t.footer,
    widthMm: t.widthMm,
    heightMm: t.heightMm,
    accentColor: t.accentColor,
    imageUrl: t.imageUrl,
    fields: t.fields,
    showBarcodeText: t.showBarcodeText,
    isDefault: t.isDefault,
  }));

  const header = (
    <PageHeader
      icon={Printer}
      title="Cetak Label Finished Goods"
      description="Pilih template dan produk, lalu cetak label ber-QR yang bisa di-scan di halaman Scan FG."
      actions={
        <span className="flex flex-wrap gap-2 print:hidden">
          <Button asChild variant="outline">
            <Link href="/mes/scan-fg">
              <ScanBarcode /> Scan FG
            </Link>
          </Button>
          {user?.role === "ADMIN" ? (
            <Button asChild variant="outline">
              <Link href="/mes/label-fg/template">Template label</Link>
            </Button>
          ) : null}
        </span>
      }
    />
  );

  if (!printable.length) {
    return (
      <main className={pageContainerClass}>
        {header}
        <EmptyState
          icon={Printer}
          title="Belum ada template label aktif"
          description="Admin perlu membuat template label (desain, ukuran kertas, gambar) lebih dulu."
        />
        {user?.role === "ADMIN" ? (
          <Button asChild>
            <Link href="/mes/label-fg/template">Buat template label</Link>
          </Button>
        ) : null}
      </main>
    );
  }

  return (
    <main className={`${pageContainerClass} print:max-w-none print:p-0`}>
      <div className="print:hidden">{header}</div>
      <LabelPrintPanel
        templates={printable}
        lots={lots}
        history={prints.map((p) => ({
          id: p.id,
          atText: stamp(p.createdAt),
          fgId: p.fgId,
          templateName: p.templateName,
          copies: p.copies,
          printedBy: p.printedBy,
          barcodes: p.barcodes,
        }))}
        initialProduct={q.product}
      />
    </main>
  );
}
