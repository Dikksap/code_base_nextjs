import { Factory, History } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ProduksiHistoryTable, type ProduksiRowView } from "@/features/mes/mes-tables";
import { ProduksiForm } from "@/features/mes/produksi-form";
import {
  loadSnapshotDb,
  openPoOptions,
  processName,
  reasonsByKind,
} from "@/features/mes/queries";

export const metadata = { title: "Input Produksi — MES" };

export default async function ProduksiPage() {
  const S = await loadSnapshotDb();
  const [reasons] = await Promise.all([reasonsByKind()]);
  const recent: ProduksiRowView[] = [...S.prod]
    .reverse()
    .slice(0, 30)
    .map((r) => ({
      id: r.id,
      timestamp: r.timestamp.toISOString(),
      poId: r.poId,
      process: processName(S, r.processId),
      operatorId: r.operatorId,
      qtyInput: r.qtyInput,
      qtyOk: r.qtyOk,
      qtyRework: r.qtyRework,
      qtyScrap: r.qtyScrap,
      note: r.note,
      status: r.status,
    }));

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-8 lg:px-8">
      <PageHeader
        icon={Factory}
        title="Produksi"
        description="Qty Input harus sama dengan OK + Rework + Scrap. Operator harus bertugas di proses yang dipilih."
      />

      <ProduksiForm
        pos={openPoOptions(S)}
        products={S.products}
        processes={S.processes.filter(
          (p) => p.active && p.kind === "Produksi" && p.id !== "P10",
        )}
        operators={S.operators.filter((o) => o.active)}
        reasons={reasons}
      />

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <History className="size-5 text-muted-foreground" />
          <h2 className="text-lg font-semibold tracking-tight">Produksi Terakhir</h2>
        </div>
        {recent.length === 0 ? (
          <EmptyState
            icon={History}
            title="Belum ada transaksi produksi"
            description="Transaksi produksi yang tersimpan akan tampil di sini."
          />
        ) : (
          <ProduksiHistoryTable rows={recent} />
        )}
      </section>
    </main>
  );
}
