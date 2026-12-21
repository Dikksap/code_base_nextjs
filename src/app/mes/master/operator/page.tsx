import { Suspense } from "react";
import { UserRound } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageLoading } from "@/components/page-loading";
import { OperatorForm } from "@/features/mes/master-forms";
import { OperatorTable, type OperatorTableView } from "@/features/mes/master-tables";
import { loadSnapshotDb, processName } from "@/features/mes/queries";

export const metadata = { title: "Operator — Master MES" };

export default function MasterOperatorPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <MasterOperatorContent />
    </Suspense>
  );
}

async function MasterOperatorContent() {
  const S = await loadSnapshotDb();

  const operatorRows: OperatorTableView[] = [...S.operators].reverse().map((o) => ({
    id: o.id,
    name: o.name ?? "—",
    processName: processName(S, o.processId),
    active: o.active,
  }));

  return (
    <section className="space-y-3">
      <OperatorForm processes={S.processes.filter((p) => p.active)} />
      {operatorRows.length === 0 ? (
        <EmptyState
          icon={UserRound}
          title="Belum ada operator"
          description="Tambahkan operator dan tentukan proses tugasnya."
        />
      ) : (
        <OperatorTable rows={operatorRows} />
      )}
    </section>
  );
}
