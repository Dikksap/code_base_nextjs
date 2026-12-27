import { Suspense } from "react";
import Link from "next/link";
import { PackageCheck, Printer, ScanBarcode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageLoading } from "@/components/page-loading";
import { PageHeader } from "@/components/page-header";
import { byId, sum, act } from "@/domain/util";
import { num, stamp } from "@/features/laporan/format";
import { Page, Report } from "@/features/laporan/report";
import { loadSnapshotDb } from "@/features/mes/queries";

export const metadata = { title: "Finished Goods — MES" };

/** Sama dengan tab FINISHED_GOODS: lot dari QC 2 Pass, sisa stok = Qty FG - terkirim. */
export default function FinishedGoodsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <FinishedGoodsContent />
    </Suspense>
  );
}

async function FinishedGoodsContent() {
  const S = await loadSnapshotDb();
  const lots = [...S.fg].reverse().map((f) => {
    const product = byId(S.products, f.productId);
    const sent = sum(S.ship.filter((s) => act(s) && s.fgId === f.id), (s) => s.qty);
    const left = act(f) ? f.qtyFg - sent : 0;
    const state = !act(f) ? "VOID" : sent === 0 ? "Siap kirim" : left <= 0 ? "Terkirim semua" : "Sebagian terkirim";
    return { f, product, sent, left, state };
  });
  const live = lots.filter((l) => act(l.f));

  const bySize = new Map<string, { labels: string[]; qty: number; sent: number; left: number }>();
  for (const l of live) {
    const labels = [l.product?.name ?? "", l.product?.variant ?? "", l.product?.color ?? "", l.product?.size ?? ""];
    const row = bySize.get(labels.join("|")) ?? { labels, qty: 0, sent: 0, left: 0 };
    row.qty += l.f.qtyFg;
    row.sent += l.sent;
    row.left += l.left;
    bySize.set(labels.join("|"), row);
  }

  return (
    <Page>
      <PageHeader
        icon={PackageCheck}
        title="Finished Goods"
        description={`${num(sum(live, (l) => l.f.qtyFg))} pcs lolos QC 2, ${num(sum(live, (l) => l.sent))} terkirim, ${num(sum(live, (l) => l.left))} tersedia.`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/mes/scan-fg">
                <ScanBarcode /> Scan barcode
              </Link>
            </Button>
            <Button asChild>
              <Link href="/mes/label-fg">
                <Printer /> Cetak label
              </Link>
            </Button>
          </>
        }
      />
      <Report
        title="Stok per produk dan ukuran"
        csv="fg-per-ukuran"
        head={["Produk", "Varian", "Warna", "Ukuran", "Qty FG", "Terkirim", "Tersedia"]}
        rows={[...bySize.values()].map((r) => [...r.labels, r.qty, r.sent, r.left])}
        empty="Belum ada Finished Goods."
      />
      <Report
        title="Lot Finished Goods"
        csv="finished-goods"
        head={["Lot", "Waktu", "PO", "Batch", "Produk", "Varian", "Warna", "Ukuran", "Qty FG", "Terkirim", "Tersedia", "Status stok", "QC sumber", "Keterangan"]}
        rows={lots.map(({ f, product, sent, left, state }) => [
          f.id, stamp(f.timestamp), f.poId, f.batchId, product?.name ?? f.label, product?.variant ?? "", product?.color ?? "", product?.size ?? "",
          f.qtyFg, sent, left, state, f.refQcId, f.note,
        ])}
        empty="Belum ada Finished Goods. Lot dibuat otomatis saat QC 2 lolos."
      />
    </Page>
  );
}
