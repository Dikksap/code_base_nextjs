import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { History, ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { P } from "@/domain/config";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { QcHistoryTable, type QcRowView } from "./mes-tables";
import { QcForm } from "./qc-form";
import { ReworkQueue } from "./rework-queue";
import {
  loadSnapshotDb,
  movementQueue,
  qcQueue,
  reasonsByKind,
  reworkQueue,
} from "./queries";

/** `part`: hanya satu bagian (tab halaman divisi). Tanpa `part`, semua bagian dan "QC Terakhir" tampil. */
export function QcPageView({ part }: { part?: "periksa" | "rework" }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <QcContent part={part} />
    </Suspense>
  );
}

async function QcContent({ part }: { part?: "periksa" | "rework" }) {
  const S = await loadSnapshotDb();
  const reasons = await reasonsByKind();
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
    <main className={pageContainerClass}>
      <PageHeader
        icon={ShieldCheck}
        title={part === "rework" ? "Rework QC" : "Quality Control"}
        description="QC 1 memeriksa hasil Topcoat, QC 2 memeriksa hasil Assembly; yang lolos QC 2 menjadi Finished Goods. Helm rework diperiksa di Antrean rework."
      />

      {part !== "rework" ? (
        <QcForm
          queue={qcQueue(S)}
          operators={S.operators.filter((o) => o.active)}
          reasons={reasons}
          unmoved={movementQueue(S).filter((m) => m.toProcess === P.QC1).reduce((t, m) => t + m.remaining, 0)}
        />
      ) : null}

      {part !== "periksa" ? [P.QC1, P.QC2].map((proc) => (
        <ReworkQueue key={proc} proc={proc} items={reworkQueue(S, proc, new Date())} operators={S.operators.filter((o) => o.active && o.processId === proc)} reasons={reasons} />
      )) : null}

      {part === "rework" && ![P.QC1, P.QC2].some((proc) => reworkQueue(S, proc, new Date()).length) ? (
        <EmptyState icon={History} title="Tidak ada antrean rework" description="Helm rework yang perlu diperiksa QC muncul di sini." />
      ) : null}

      {!part ? (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <History className="size-4 text-muted-foreground" />
            <h2 className="text-base font-semibold tracking-tight">QC Terakhir</h2>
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
      ) : null}
    </main>
  );
}
