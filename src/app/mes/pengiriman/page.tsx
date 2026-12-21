import { Suspense } from "react";
import { History, Truck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageLoading } from "@/components/page-loading";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { PengirimanHistoryTable, type PengirimanRowView } from "@/features/mes/mes-tables";
import { PengirimanForm } from "@/features/mes/pengiriman-form";
import { fgLots, loadSnapshotDb } from "@/features/mes/queries";

export const metadata = { title: "Pengiriman — MES" };

export default function PengirimanPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PengirimanContent />
    </Suspense>
  );
}

async function PengirimanContent() {
  const S = await loadSnapshotDb();
  const lots = fgLots(S);
  const recent: PengirimanRowView[] = [...S.ship]
    .reverse()
    .slice(0, 30)
    .map((r) => ({
      id: r.id,
      timestamp: r.timestamp.toISOString(),
      fgId: r.fgId,
      poId: r.poId,
      qty: r.qty,
      destination: r.destination,
      docRef: r.docRef,
      status: r.status,
    }));

  return (
    <main className={pageContainerClass}>
      <PageHeader
        icon={Truck}
        title="Pengiriman"
        description="Pengiriman parsial dari lot Finished Goods; jumlah kumulatif tidak boleh melebihi Qty FG lot tersebut."
      />

      <PengirimanForm
        lots={lots}
        operators={S.operators.filter((o) => o.active)}
      />

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <History className="size-4 text-muted-foreground" />
          <h2 className="text-base font-semibold tracking-tight">Pengiriman Terakhir</h2>
        </div>
        {recent.length === 0 ? (
          <EmptyState
            icon={History}
            title="Belum ada pengiriman"
            description="Transaksi pengiriman yang tersimpan akan tampil di sini."
          />
        ) : (
          <PengirimanHistoryTable rows={recent} />
        )}
      </section>
    </main>
  );
}
