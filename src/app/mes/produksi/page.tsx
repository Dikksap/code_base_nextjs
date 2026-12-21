import { Suspense } from "react";
import { Factory, History } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageLoading } from "@/components/page-loading";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { ProduksiHistoryTable, type ProduksiRowView } from "@/features/mes/mes-tables";
import { ProduksiForm } from "@/features/mes/produksi-form";
import {
  loadSnapshotDb,
  openPoOptions,
  processName,
  reasonsByKind,
} from "@/features/mes/queries";

export const metadata = { title: "Input Produksi — MES" };

export default function ProduksiPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <ProduksiContent />
    </Suspense>
  );
}

async function ProduksiContent() {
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
    <main className={pageContainerClass}>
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
          <History className="size-4 text-muted-foreground" />
          <h2 className="text-base font-semibold tracking-tight">Produksi Terakhir</h2>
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
