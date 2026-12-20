import { History, ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { productLabel } from "@/domain/rs";
import { QcHistoryTable, type QcRowView } from "@/features/mes/mes-tables";
import { QcForm } from "@/features/mes/qc-form";
import {
  loadSnapshotDb,
  openPoOptions,
  qcCandidates,
  reasonsByKind,
} from "@/features/mes/queries";

export const metadata = { title: "Input QC — MES" };

export default async function QcPage({
  searchParams,
}: {
  searchParams: Promise<{ po?: string }>;
}) {
  const { po: poParam } = await searchParams;
  const S = await loadSnapshotDb();
  const [reasons] = await Promise.all([reasonsByKind()]);
  const pos = openPoOptions(S);
  const selectedPo = pos.find((p) => p.id === poParam) ?? pos[0] ?? null;
  const productLabels: Record<string, string> = {};
  for (const p of S.products) productLabels[p.id] = productLabel(S, p.id);
  const recent: QcRowView[] = [...S.qc]
    .reverse()
    .slice(0, 30)
    .map((r) => ({
      id: r.id,
      timestamp: r.timestamp.toISOString(),
      poId: r.poId,
      stage: r.stage,
      refId: r.refId,
      qtyCheck: r.qtyCheck,
      qtyPass: r.qtyPass,
      qtyRework: r.qtyRework,
      qtyScrap: r.qtyScrap,
      status: r.status,
    }));

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-8 lg:px-8">
      <PageHeader
        icon={ShieldCheck}
        title="Quality Control"
        description="Qty Check harus sama dengan Pass + Rework + Scrap. QC 1 memeriksa Topcoat dan hasil RETURN; QC 2 memeriksa Assembly dan Qty Pass-nya otomatis menjadi Finished Goods."
      />

      <QcForm
        pos={pos}
        selectedPo={selectedPo}
        candidatesByStage={{
          "QC 1": selectedPo ? qcCandidates(S, selectedPo.id, "QC 1") : [],
          "QC 2": selectedPo ? qcCandidates(S, selectedPo.id, "QC 2") : [],
        }}
        operators={S.operators.filter((o) => o.active)}
        productLabels={productLabels}
        reasons={reasons}
      />

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <History className="size-5 text-muted-foreground" />
          <h2 className="text-lg font-semibold tracking-tight">QC Terakhir</h2>
        </div>
        {recent.length === 0 ? (
          <EmptyState
            icon={History}
            title="Belum ada transaksi QC"
            description="Transaksi QC yang tersimpan akan tampil di sini."
          />
        ) : (
          <QcHistoryTable rows={recent} />
        )}
      </section>
    </main>
  );
}
