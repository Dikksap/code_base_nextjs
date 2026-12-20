import { History, Truck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PengirimanHistoryTable, type PengirimanRowView } from "@/features/mes/mes-tables";
import { PengirimanForm } from "@/features/mes/pengiriman-form";
import { fgLots, loadSnapshotDb } from "@/features/mes/queries";

export const metadata = { title: "Pengiriman — MES" };

export default async function PengirimanPage() {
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
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-8 lg:px-8">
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
          <History className="size-5 text-muted-foreground" />
          <h2 className="text-lg font-semibold tracking-tight">Pengiriman Terakhir</h2>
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
