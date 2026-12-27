import { Suspense } from "react";
import Link from "next/link";
import { ScanBarcode } from "lucide-react";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { PageLoading } from "@/components/page-loading";
import { Button } from "@/components/ui/button";
import { stamp } from "@/features/laporan/format";
import { ScanFgForm, type RecentScan } from "@/features/label/scan-form";
import { db } from "@/lib/db";

export const metadata = { title: "Scan Barcode FG — MES" };

type Query = Promise<{ code?: string }>;

export default function ScanFgPage({ searchParams }: { searchParams: Query }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <ScanFgContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ScanFgContent({ searchParams }: { searchParams: Query }) {
  const [q, rows] = await Promise.all([
    searchParams,
    db.fgScanLog.findMany({ orderBy: { id: "desc" }, take: 30 }),
  ]);
  const recent: RecentScan[] = rows.map((r) => ({
    id: r.id,
    code: r.code,
    fgCode: r.fgCode,
    barcode: r.barcode,
    found: r.found,
    scannedBy: r.scannedBy,
    atText: stamp(r.createdAt),
  }));

  return (
    <main className={pageContainerClass}>
      <PageHeader
        icon={ScanBarcode}
        title="Scan Barcode Finished Goods"
        description="Pindai label produk jadi untuk memeriksa lot, produk, dan sisa stoknya. Semua scan tercatat di riwayat."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/mes/label-fg">Cetak label</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/mes/finished-goods">Finished Goods</Link>
            </Button>
          </>
        }
      />
      <ScanFgForm initialCode={q.code} recent={recent} />
    </main>
  );
}
