import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { ArrowLeftRight, History } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import {
  PerpindahanHistoryTable,
  type PerpindahanRowView,
} from "@/features/mes/mes-tables";
import { PerpindahanForm } from "@/features/mes/perpindahan-form";
import {
  loadSnapshotDb,
  movementQueue,
  processName,
} from "@/features/mes/queries";

export const metadata = { title: "Input Perpindahan — MES" };

export default function PerpindahanPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PerpindahanContent />
    </Suspense>
  );
}

async function PerpindahanContent() {
  const S = await loadSnapshotDb();
  const recent: PerpindahanRowView[] = [...S.mov]
    .reverse()
    .slice(0, 30)
    .map((r) => ({
      id: r.id,
      timestamp: r.timestamp.toISOString(),
      poId: r.poId,
      flow: `${processName(S, r.fromProcess)} → ${processName(S, r.toProcess)}`,
      type: r.type,
      refId: r.refId,
      qty: r.qty,
      status: r.status,
    }));

  return (
    <main className={pageContainerClass}>
      <PageHeader
        icon={ArrowLeftRight}
        title="Perpindahan"
        description="Catat barang yang berpindah: lanjut ke proses berikutnya, masuk Rework, atau kembali dari Rework ke QC 1."
      />

      <PerpindahanForm queue={movementQueue(S)} operators={S.operators.filter((o) => o.active)} />

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <History className="size-4 text-muted-foreground" />
          <h2 className="text-base font-semibold tracking-tight">Perpindahan Terakhir</h2>
        </div>
        {recent.length === 0 ? (
          <EmptyState
            icon={History}
            title="Belum ada perpindahan"
            description="Transaksi perpindahan yang tersimpan akan tampil di sini."
          />
        ) : (
          <PerpindahanHistoryTable rows={recent} />
        )}
      </section>
    </main>
  );
}
