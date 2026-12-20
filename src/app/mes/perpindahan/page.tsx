import { ArrowLeftRight, History } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { productLabel } from "@/domain/rs";
import {
  PerpindahanHistoryTable,
  type PerpindahanRowView,
} from "@/features/mes/mes-tables";
import { PerpindahanForm } from "@/features/mes/perpindahan-form";
import {
  loadSnapshotDb,
  movementCandidates,
  openPoOptions,
  processName,
} from "@/features/mes/queries";

export const metadata = { title: "Input Perpindahan — MES" };

export default async function PerpindahanPage({
  searchParams,
}: {
  searchParams: Promise<{ po?: string }>;
}) {
  const { po: poParam } = await searchParams;
  const S = await loadSnapshotDb();
  const pos = openPoOptions(S);
  const selectedPo = pos.find((p) => p.id === poParam) ?? pos[0] ?? null;
  const candidates = selectedPo ? movementCandidates(S, selectedPo.id) : [];
  const productLabels: Record<string, string> = {};
  for (const p of S.products) productLabels[p.id] = productLabel(S, p.id);
  const processNames: Record<string, string> = {};
  for (const p of S.processes) processNames[p.id] = p.name;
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
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-8 lg:px-8">
      <PageHeader
        icon={ArrowLeftRight}
        title="Perpindahan"
        description="Alur ditentukan referensi: NORMAL ke proses berikutnya, REWORK ke P10, RETURN dari Rework kembali ke QC 1 (otomatis menutup rework)."
      />

      <PerpindahanForm
        pos={pos}
        selectedPo={selectedPo}
        candidates={candidates}
        operators={S.operators.filter((o) => o.active)}
        productLabels={productLabels}
        processNames={processNames}
      />

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <History className="size-5 text-muted-foreground" />
          <h2 className="text-lg font-semibold tracking-tight">Perpindahan Terakhir</h2>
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
